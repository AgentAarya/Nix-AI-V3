if(window.Lenis&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  new Lenis({autoRaf:true,anchors:true,duration:1.1});
}
const form=document.getElementById('login'),password=document.getElementById('password'),status=document.getElementById('login-status'),btn=document.getElementById('unlock-button');
document.getElementById('show').addEventListener('click',e=>{password.type=password.type==='password'?'text':'password';e.target.textContent=password.type==='password'?'Show':'Hide';});
form.addEventListener('submit',async e=>{
  e.preventDefault();btn.disabled=true;status.textContent='Unlocking…';
  try{const response=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:password.value})});
    const data=await response.json();password.value='';if(!response.ok)throw Error(data.error);location.assign('/workspace');
  }catch(e){status.textContent=e.message;btn.disabled=false;}
});
