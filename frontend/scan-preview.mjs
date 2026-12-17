// Standalone loopback preview. No database, authentication cookies or remote AI.
import {createServer} from 'vite';
import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,extname} from 'node:path';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';

process.env.OPENROUTER_API_KEY='';
const require=createRequire(import.meta.url);
const multer=require('multer');
const {scanApplication}=require('../backend/services/applicationScan');
const {evaluateWithOpenRouter}=require('../backend/services/openRouterService');
const job={title:'Cloud Engineer',required_skills:['AWS','Terraform','Linux','CI/CD'],required_experience:'3 years',
  required_qualifications:['AWS Solutions Architect'],rubric:{weights:{skills:50,experience:25,education:25,communication:0}}};
const fields=[{key:'experience',label:'Years of experience',type:'number'},{key:'project',type:'textarea'}];
const port=Number(process.env.SCAN_PREVIEW_PORT || 5192);
const origin='http://127.0.0.1:'+port;
const server=await createServer({root:fileURLToPath(new URL('.',import.meta.url)),server:{host:'127.0.0.1',port,strictPort:true,cors:false},
  plugins:[{name:'local-scan',configureServer(dev){
    dev.middlewares.use('/_scan', async (req,res)=>{
      if(req.method!=='POST'||req.headers.origin!==origin||req.headers.host!=='127.0.0.1:'+port||req.headers['x-local-scan']!=='1'){
        res.writeHead(403).end();return;
      }
      const folder=await mkdtemp(join(tmpdir(),'cv-scan-'));
      try{
        const upload=multer({storage:multer.diskStorage({destination:folder,
          filename:(_,file,cb)=>cb(null,randomUUID()+extname(file.originalname).toLowerCase())}),
          limits:{files:4,fileSize:5*1024*1024,fields:3},
          fileFilter:(_,f,cb)=>cb(null,(f.fieldname==='cv_file'?/\.(pdf|docx?)$/i:/\.(png|jpe?g|pdf|docx?)$/i).test(f.originalname))
        }).fields([{name:'cv_file',maxCount:1},{name:'certificate_file',maxCount:3}]);
        await new Promise((resolve,reject)=>upload(req,res,e=>e?reject(e):resolve()));
        if(!req.files.cv_file)throw new Error('Select a PDF or Word CV.');
        const files=Object.values(req.files).flat();
        res.writeHead(200,{'Content-Type':'application/x-ndjson','Cache-Control':'no-store'});
        const advance=stage=>res.write(JSON.stringify({stage})+'\n');
        advance(0);
        const {cv_text,text,requirements,match,scan_report}=await scanApplication({job,fields,files,body:req.body,advance});
        if(!cv_text.trim())throw new Error('No text found. Use a text-based PDF or Word CV.');
        const result=await evaluateWithOpenRouter(text,'',requirements);
        advance(4);
        res.end(JSON.stringify({row:{cv_id:randomUUID(),candidate_name:req.body.name || 'Test applicant',
          scan_report,score:result.final_score,score_breakdown:result.score_breakdown,details:result.details,...match}})+'\n');
      }catch(e){
        res.end(JSON.stringify({error:e.message})+'\n');
      }finally{await rm(folder,{recursive:true,force:true});}
    });
  }}]});
await server.listen();
console.log(origin+'/preview/scan');
