/* Small shared, dependency-free UI helpers for MIG pages. */
(function(global){
  'use strict';
  function create(tag,options){
    const opts=options||{},node=document.createElement(tag);
    if(opts.className)node.className=opts.className;
    if(opts.text!==undefined)node.textContent=String(opts.text);
    if(opts.attrs)Object.entries(opts.attrs).forEach(([key,value])=>{if(value!==null&&value!==undefined)node.setAttribute(key,String(value))});
    return node;
  }
  function announce(message,kind){
    let region=document.getElementById('mig-live-region');
    if(!region){region=create('div',{attrs:{id:'mig-live-region','aria-live':'polite','aria-atomic':'true'}});Object.assign(region.style,{position:'absolute',width:'1px',height:'1px',padding:'0',margin:'-1px',overflow:'hidden',clip:'rect(0,0,0,0)',whiteSpace:'nowrap',border:0});document.body.appendChild(region)}
    region.dataset.kind=kind||'info';region.textContent='';requestAnimationFrame(()=>{region.textContent=String(message)});
  }
  global.MIGUI=Object.freeze({create,announce});
})(window);
