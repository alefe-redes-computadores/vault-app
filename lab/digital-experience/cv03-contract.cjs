"use strict";
// Nonvisual review contract only. No rendering, send, activation, patch or production deployment.
function evaluate(model,inventory,evidence={}){
 const row=inventory?.templates?.find(t=>t.id===model.template);
 if(model.applicability==="hold")return "HOLD_METHOD";
 if(evidence.visualApproval!==true)return "HOLD_VISUAL";
 if(!row||inventory?.scope!=="auth-configuration-only")return "HOLD_ADMIN_READBACK";
 if(model.id==="A01"&&inventory.auth?.emailEnabled===true)return "ELIGIBLE_FOR_REVIEW";
 if(model.id==="A02"&&inventory.auth?.emailEnabled===true&&inventory.auth?.signupDisabled===false&&inventory.auth?.automaticEmailConfirmation===false)return "ELIGIBLE_FOR_REVIEW";
 if(model.template.endsWith("_notification")&&row.enabled===false)return "DISABLED_PRESERVE";
 if(model.template.endsWith("_notification")&&row.enabled===true&&evidence.actualFlowVerified===true)return "ELIGIBLE_FOR_REVIEW";
 if(model.id==="A04"&&inventory.auth?.emailEnabled===true&&typeof inventory.auth?.secureEmailChange==="boolean"&&evidence.actualFlowVerified===true)return "ELIGIBLE_FOR_REVIEW";
 if(model.id==="A09"&&evidence.qaInviteRequired===true&&evidence.actualFlowVerified===true)return "ELIGIBLE_FOR_REVIEW";
 return "HOLD_APPLICABILITY";
}
function expectedVariables(model){return [...new Set([...(model.cta?["ConfirmationURL"]:[]),...model.fields.map(x=>x.variable)])].sort();}
function validateReference(ref){
 const expected={A01:["ConfirmationURL"],A02:["ConfirmationURL"],A03:[],A04:["ConfirmationURL","NewEmail"],A05:["Email","OldEmail"],A06:["Token"],A07:["Provider"],A08:["Provider"],A09:["ConfirmationURL"],A10:["ConfirmationURL"]};
 if(ref.status!=="REFERENCE_ONLY_NOT_APPROVED_FOR_INSTALLATION"||ref.models.length!==10||new Set(ref.models.map(x=>x.id)).size!==10)throw Error("Invalid reference");
 for(const m of ref.models){if(JSON.stringify(expectedVariables(m))!==JSON.stringify(expected[m.id]))throw Error("Variable contract: "+m.id);if(!m.title||!m.subject||!m.body||!m.warning||!m.warningTitle||m.page<4||m.page>13)throw Error("Incomplete copy: "+m.id);}
 return true;
}
function selfTest(ref){
 const checks=[];const ok=(x,n)=>{if(!x)throw Error(n);checks.push(n);};ok(validateReference(ref),"ten reference contracts");
 const m=id=>ref.models.find(x=>x.id===id);
 const inv={scope:"auth-configuration-only",auth:{emailEnabled:true,signupDisabled:false,automaticEmailConfirmation:false,secureEmailChange:true},templates:ref.models.map(t=>({id:t.template,enabled:true}))};
 const e={visualApproval:true,actualFlowVerified:true,qaInviteRequired:true};
 ok(ref.models.every(x=>evaluate(x,inv)!=="ELIGIBLE_FOR_REVIEW"),"no automatic visual approval");
 ok(evaluate(m("A06"),inv,e)==="HOLD_METHOD"&&evaluate(m("A10"),inv,e)==="HOLD_METHOD","methods remain HOLD");
 ok(evaluate(m("A01"),null,e)==="HOLD_ADMIN_READBACK","unknown admin blocks");
 ok(evaluate(m("A01"),inv,e)==="ELIGIBLE_FOR_REVIEW","recovery eligibility");
 ok(evaluate(m("A02"),inv,e)==="ELIGIBLE_FOR_REVIEW","signup eligibility");
 ok(evaluate(m("A02"),{...inv,auth:{...inv.auth,automaticEmailConfirmation:true}},e)==="HOLD_APPLICABILITY","autoconfirm does not add email");
 ok(evaluate(m("A02"),{...inv,auth:{...inv.auth,signupDisabled:true}},e)==="HOLD_APPLICABILITY","signup disabled");
 ok(evaluate(m("A03"),inv,{visualApproval:true})==="HOLD_APPLICABILITY","flag alone insufficient");
 ok(evaluate(m("A03"),{...inv,templates:[{id:m("A03").template,enabled:false}]},e)==="DISABLED_PRESERVE","disabled notification preserved");
 ok(evaluate(m("A03"),inv,e)==="ELIGIBLE_FOR_REVIEW","existing password change");
 ok(evaluate(m("A04"),{...inv,auth:{...inv.auth,secureEmailChange:null}},e)==="HOLD_APPLICABILITY","email confirmation policy unknown");
 ok(evaluate(m("A04"),inv,e)==="ELIGIBLE_FOR_REVIEW","existing email flow only");
 ok(m("A04").variant.page===14,"current recipient reference");
 ok(evaluate(m("A09"),inv,{visualApproval:true,actualFlowVerified:true})==="HOLD_APPLICABILITY","no extra invite");
 ok(evaluate(m("A09"),inv,e)==="ELIGIBLE_FOR_REVIEW","requested QA invite");
 ok(ref.models.filter(x=>x.cta).length===5,"five link models");
 ok(ref.models.filter(x=>x.fields.some(f=>f.variable==="Token")).length===1,"OTP only A06");
 ok(ref.models.filter(x=>x.template.endsWith("_notification")).every(x=>!x.cta),"security notices have no auth action");
 return checks;
}
module.exports={evaluate,expectedVariables,validateReference,selfTest};
if(require.main===module){const ref=require("./cv03-reference.json");const checks=selfTest(ref);console.log(JSON.stringify({result:"PASS_SYNTHETIC",checks:checks.length,checksRun:checks},null,2));}
