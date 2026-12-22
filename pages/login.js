import {readRecord,validateEnvelope,unlockVault} from './vault.js';
const $=id=>document.getElementById(id);
const form=$('login'), password=$('password'), confirmPass=$('confirm-password'), status=$('login-status'), button=$('unlock-button');
let existing=null,restore=null,ready=false,lenis;
if(window.Lenis&&!matchMedia('(prefers-reduced-motion: reduce)').matches){lenis=new Lenis({autoRaf:true,anchors:true,duration:1.1})}
function setupMode(){const creating=!existing&&!restore;$('confirm-row').hidden=!creating;confirmPass.required=creating;password.autocomplete=creating?'new-password':'current-password';$('lock-title').textContent=restore?'Restore your vault':creating?'Create your private vault.':'Welcome back.';button.textContent=creating?'Create encrypted vault →':'Unlock workspace →';}
try{existing=await readRecord();ready=true;setupMode()}catch(e){status.textContent=e.message;button.disabled=true}
$('show').onclick=e=>{password.type=password.type==='password'?'text':'password';e.target.textContent=password.type==='password'?'Show':'Hide'};
$('restore').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>100*1024*1024)throw Error('Backup too large.');const candidate=validateEnvelope(JSON.parse(await file.text()));if(existing&&!confirm('Restore will replace this browser’s existing vault after successful password verification. Continue?')){e.target.value='';return}restore=candidate;setupMode();status.textContent='Enter the password used to encrypt this backup.'}catch(err){restore=null;setupMode();status.textContent=err.message}};
form.onsubmit=async e=>{e.preventDefault();if(!ready)return;if(!existing&&!restore&&password.value!==confirmPass.value){status.textContent='Passwords do not match.';return}button.disabled=true;status.textContent='Unlocking securely…';
  let vault;
  try{vault=await unlockVault(password.value,{restore});password.value='';confirmPass.value='';lenis?.destroy();const view=$('workspace-template').content.cloneNode(true);document.body.className='workspace';document.body.replaceChildren(view);window.scrollTo(0,0);await (await import('./script.js')).start(vault)}
  catch(e){vault?.lock();if(!document.getElementById('login')){alert('Workspace could not load. Reloading.');location.reload();return}status.textContent=e.message;button.disabled=false}
};
