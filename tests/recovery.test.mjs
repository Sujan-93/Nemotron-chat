import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnose,fallbackPolicy} from '../lib/recovery.mjs';

test('deterministic rejections are never replayed to another model',()=>{
  for(const kind of ['filtered','input too large','input rejected'])
    assert.deepEqual(fallbackPolicy({kind}),{fallback:false,crossProviderOnly:false},kind);
});
test('access and quota failures may only cross provider',()=>{
  for(const status of [401,403,429]){
    const issue=diagnose(Object.assign(Error('provider error'),{status}));
    assert.deepEqual(fallbackPolicy(issue),{fallback:true,crossProviderOnly:true},String(status));
  }
});
test('transient and model-specific failures may fall back normally',()=>{
  for(const kind of ['connection interrupted','request timed out','service unavailable','model unavailable','empty reply','no visible tokens','unsupported options'])
    assert.deepEqual(fallbackPolicy({kind}),{fallback:true,crossProviderOnly:false},kind);
});
