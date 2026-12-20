// Simulate native history traversal for the team DOM integration checks.
module.exports=function installHistory(context){
 const {window}=context,entries=[{hash:'#team',state:null}];
 let index=0;
 window.location={hash:'#team'};
 window.scrollTo=(_,y)=>{window.scrollY=y;};
 context.MobileUI.afterDialogClose=fn=>fn();
 context.browserHistory=(method,state,_,hash)=>{
  if(method==='go'){
   index+=state;
   window.location.hash=entries[index].hash;
   window.history.state=entries[index].state;
   context.stats.navigate(window.location.hash);
   return;
  }
  if(method==='pushState')entries.splice(++index);
  entries[index]={state,hash};
  window.history.state=state;
  window.location.hash=hash;
 };
};
