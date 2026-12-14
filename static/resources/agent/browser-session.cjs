'use strict';

const DEFAULT_CDP_ENDPOINT='http://127.0.0.1:9222';
const MAIN_ORIGIN='https://2026.holidayhackchallenge.com';

function originOf(raw){
 try{return new URL(raw).origin;}catch{return null;}
}

function pagesForOrigin(browser,origin){
 if(!browser||typeof browser.contexts!=='function')throw Error('A connected browser is required');
 return browser.contexts().flatMap(context=>context.pages()).filter(page=>originOf(page.url())===origin);
}

function requireSinglePage(browser,{origin=MAIN_ORIGIN,label='HHC game'}={}){
 const pages=pagesForOrigin(browser,origin);
 if(pages.length!==1)throw Error(`Expected exactly one ${label} tab at ${origin}; found ${pages.length}`);
 return pages[0];
}

async function attach({endpoint=process.env.HHC_CDP_ENDPOINT||DEFAULT_CDP_ENDPOINT,chromium=null}={}){
 const driver=chromium||require('playwright-core').chromium;
 const browser=await driver.connectOverCDP(endpoint);
 return {
  browser,
  endpoint,
  mainPage(options={}){return requireSinglePage(browser,{origin:MAIN_ORIGIN,...options});},
  pages(origin){return pagesForOrigin(browser,origin);},
  // This is a borrowed CDP browser. Deliberately do not expose close(). The
  // CLI process exiting releases its transport without owning Chrome's life.
  ownership:'borrowed'
 };
}

module.exports={DEFAULT_CDP_ENDPOINT,MAIN_ORIGIN,originOf,pagesForOrigin,requireSinglePage,attach};

