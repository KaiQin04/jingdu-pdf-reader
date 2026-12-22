// A mounted mode owns its DOM queries and global listeners. Async continuations
// retain the old root, never the next mode's same-named elements.
export function createViewScope(root=globalThis.document,host=null){
 let active=true;const listeners=[];
 const wrap=(target,isDocument=false)=>new Proxy(target,{set(object,key,value){return Reflect.set(object,key,value,object);},get(object,key){
  if(key==='addEventListener')return(type,callback,options)=>{
   const guarded=event=>{if(active)typeof callback==='function'?callback(event):callback.handleEvent(event);};
   object.addEventListener(type,guarded,options);listeners.push(()=>object.removeEventListener(type,guarded,options));
  };
  if(isDocument&&root!==object){
   if(key==='getElementById')return id=>root.querySelector('#'+id);
   if(key==='querySelector'||key==='querySelectorAll')return root[key].bind(root);
  }
  const value=Reflect.get(object,key,object);return typeof value==='function'?value.bind(object):value;
 }});
 const scopedHost=host?new Proxy(host,{get(object,key){const value=Reflect.get(object,key,object);return typeof value==='function'?(...args)=>{
  if(!active)throw Error('VIEW_CLOSED');return value.apply(object,args);
 }:value;}}):null;
 return {document:wrap(globalThis.document,true),window:wrap(globalThis.window),host:scopedHost,get active(){return active;},dispose(){active=false;for(const remove of listeners)remove();listeners.length=0;}};
}
