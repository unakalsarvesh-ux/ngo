const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const {Readable,Writable}=require('node:stream');

function loadHandler(root){
 let handler;
 const fakeServer={on(){return this},listen(_port,_host,cb){if(typeof _host==='function')_host();else if(cb)cb();return this}};
 const fakeHttp={createServer(fn){handler=fn;return fakeServer}};
 const source=fs.readFileSync(path.join(__dirname,'server.js'),'utf8');
 const sandbox={require(name){return name==='node:http'?fakeHttp:require(name)},__dirname:root,process:{env:{},exitCode:0},console:{log(){},error(){}}};
 vm.runInNewContext(source,sandbox,{filename:'server.js'});
 return handler;
}
async function request(handler,method,url,{body,cookie,headers={}}={}){
 const req=Object.assign(Readable.from(body===undefined?[]:[Buffer.from(JSON.stringify(body))]),{method,url,headers:{...(cookie?{cookie}:{}),...headers}});
 class Response extends Writable{constructor(){super();this.chunks=[];this.headers={}}_write(chunk,_encoding,done){this.chunks.push(Buffer.from(chunk));done()}setHeader(k,v){this.headers[k.toLowerCase()]=v}writeHead(code,headers={}){this.statusCode=code;Object.assign(this.headers,Object.fromEntries(Object.entries(headers).map(([k,v])=>[k.toLowerCase(),v])));return this}getHeader(k){return this.headers[k.toLowerCase()]}}
 const res=new Response();const finished=new Promise((resolve,reject)=>{res.once('finish',resolve);res.once('error',reject)});await handler(req,res);await finished;const text=Buffer.concat(res.chunks).toString();let data=text;try{data=JSON.parse(text)}catch{}return {status:res.statusCode,headers:res.headers,data,text};
}

test('public routes, sessions, donation receipt to stock, and distribution workflow',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'cc-smoke-'));
 fs.cpSync(path.join(__dirname,'public'),path.join(root,'public'),{recursive:true});
 fs.copyFileSync(path.join(__dirname,'data.json'),path.join(root,'data.json'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const handler=loadHandler(root);

 const home=await request(handler,'GET','/');
 assert.equal(home.status,200);assert.match(home.text,/Community Connect/);assert.match(home.text,/app\.js/);
 const frontend=fs.readFileSync(path.join(root,'public','app.js'),'utf8');
 assert.match(frontend,/function auth/);assert.match(frontend,/async function api/);
 const health=await request(handler,'GET','/api/health');assert.equal(health.status,200);assert.equal(health.data.ok,true);
 const anon=await request(handler,'GET','/api/auth/me');assert.equal(anon.status,200);assert.equal(anon.data.user,null);
 assert.equal((await request(handler,'GET','/api/dashboard/summary')).status,401);

 const reg=await request(handler,'POST','/api/auth/register',{body:{name:'Smoke Donor',email:'smoke-donor@example.test',password:'StrongPass26!'}});
 assert.equal(reg.status,201);assert.equal(reg.data.user.role,'DONOR');assert.ok(reg.headers['set-cookie'].includes('HttpOnly'));assert.ok(!('salt'in reg.data.user));
 const donorCookie=reg.headers['set-cookie'].split(';')[0];
 const newDonation=await request(handler,'POST','/api/donations',{cookie:donorCookie,body:{type:'Physical',category:'Books',item:'Smoke Test Supplies',quantity:5,unit:'items'}});
 assert.equal(newDonation.status,201);assert.equal(newDonation.data.item.status,'Pending');
 const own=await request(handler,'GET','/api/donations',{cookie:donorCookie});assert.ok(own.data.items.some(x=>x.id===newDonation.data.item.id));
 assert.equal((await request(handler,'GET','/api/beneficiaries',{cookie:donorCookie})).status,403);

 const login=await request(handler,'POST','/api/auth/login',{body:{email:'admin@communityconnect.demo',password:'CommunityDemo26!'}});
 assert.equal(login.status,200);const adminCookie=login.headers['set-cookie'].split(';')[0];
 for(const status of ['Approved','Received']){const changed=await request(handler,'PATCH',`/api/donations/${newDonation.data.item.id}/status`,{cookie:adminCookie,body:{status}});assert.equal(changed.status,200,JSON.stringify(changed.data))}
 const resources=await request(handler,'GET','/api/resources',{cookie:adminCookie});const newResource=resources.data.items.find(x=>x.name==='Smoke Test Supplies');assert.ok(newResource);assert.equal(newResource.quantity,5);
 const data=JSON.parse(fs.readFileSync(path.join(root,'data.json'),'utf8')),beneficiary=data.beneficiaries[0];
 const distribution=await request(handler,'POST','/api/distributions',{cookie:adminCookie,body:{resourceId:newResource.id,beneficiaryId:beneficiary.id,quantity:2}});assert.equal(distribution.status,201);
 const after=await request(handler,'GET','/api/resources',{cookie:adminCookie});assert.equal(after.data.items.find(x=>x.id===newResource.id).quantity,3);
 const overdraw=await request(handler,'POST','/api/distributions',{cookie:adminCookie,body:{resourceId:newResource.id,beneficiaryId:beneficiary.id,quantity:4}});assert.equal(overdraw.status,400);
 const unchanged=await request(handler,'GET','/api/resources',{cookie:adminCookie});assert.equal(unchanged.data.items.find(x=>x.id===newResource.id).quantity,3);
 const out=await request(handler,'POST','/api/auth/logout',{cookie:donorCookie});assert.equal(out.status,200);
});
