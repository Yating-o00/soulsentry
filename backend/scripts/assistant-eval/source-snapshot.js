import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
export function sourceSnapshot(checkout){
 const git=args=>execFileSync('git',args,{cwd:checkout,encoding:'utf8'});
 const files=git(['ls-files','-z','--cached','--others','--exclude-standard']).split('\0').filter(Boolean).sort();
 const hash=createHash('sha256');for(const file of files){hash.update(file+'\0');try{hash.update(readFileSync(join(checkout,file)));}catch(error){if(error.code!=='ENOENT')throw error;hash.update('deleted');}hash.update('\0');}
 return {commit:git(['rev-parse','HEAD']).trim(),treeDigest:hash.digest('hex'),dirty:!!git(['status','--porcelain']).trim()};
}
