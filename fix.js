const fs=require('fs');
let f=fs.readFileSync('d:/Projects/new-note/public/index.html','utf8');
let lines=f.split(/\\r?\\n/);
let out=[];
for(let i=0;i<lines.length;i++){
  if(lines[i].includes('share-btn') && lines[i].includes('shareNote') && i+1<lines.length && lines[i+1].trim()===''){
    out.push(lines[i]);
    i++;
  }else{
    out.push(lines[i]);
  }
}
fs.writeFileSync('d:/Projects/new-note/public/index.html',out.join('\\n'),'utf8');