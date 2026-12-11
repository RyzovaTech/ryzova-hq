import {DEFAULT_CURRENCIES} from "./money";
import {DEFAULT_WIDGETS,STATE_VERSION} from "./seed";
import {resolveRange,todayISO} from "./dates";
import type {HQState} from "./types";

/** Explicit initialization only. No demo seed, fictional balances, users or rates. */
export function createEmptyWorkspace(today=todayISO()):HQState {
 return {
  version:STATE_VERSION,reportingCurrency:"USD",
  company:{name:"Ryzova",legalName:"",tagline:"",domain:"ryzova.com",country:"",founded:"",founder:"",email:"",fiscalYearStartMonth:1},
  currencies:DEFAULT_CURRENCIES.map(c=>({...c})),rates:[],
  businessUnits:[
   {id:"bu-company",name:"Ryzova General",kind:"company",description:"Shared company costs"},
   {id:"bu-products",name:"Products",kind:"products",description:"Product projects"},
   {id:"bu-studio",name:"Studio",kind:"studio",description:"Client projects"},
   {id:"bu-research",name:"Research",kind:"research",description:"Research projects"}
  ],
  categories:[{id:"cat-other-inc",name:"Other income",kind:"income",color:1},{id:"cat-cloud",name:"Cloud and hosting",kind:"expense",color:2},{id:"cat-software",name:"Software and tools",kind:"expense",color:3}],
  accounts:[{id:"acc-usd",name:"Unallocated USD",type:"wallet",currency:"USD",openingBalanceMinor:0}],
  productCategories:[{id:"pc-productivity",name:"General"}],
  transactions:[],recurring:[],budgets:[],products:[],metrics:[],valuations:[],projects:[],tasks:[],milestones:[],goals:[],notes:[],links:[],activity:[],charts:[],invites:[],
  notifications:{overdue:true,milestones:true,budgets:true,weeklyDigest:false},
  ui:{theme:"dark",sidebarCollapsed:false,displayCurrency:"USD",dateRange:resolveRange("12m",today),widgets:DEFAULT_WIDGETS.map(w=>({...w})),notificationsRead:[]},
 };
}
