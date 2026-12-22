import test from 'node:test';
import assert from 'node:assert/strict';
import {translate,readLanguage,UI_LANGUAGE_KEY} from '../lib/ui-language.ts';
test('Hindi translates core labels while English and unknown user content stay unchanged',()=>{
 assert.equal(translate('hi','Continue with Google'),'Google से आगे बढ़ें');
 assert.equal(translate('en','Continue with Google'),'Continue with Google');
 assert.equal(translate('hi','A user wrote this'),'A user wrote this');
});
test('language preference accepts only supported locales and survives blocked storage',()=>{
 assert.equal(readLanguage({getItem:()=> 'hi'}),'hi');
 assert.equal(readLanguage({getItem:()=> 'fr'}),'en');
 assert.equal(readLanguage({getItem:()=>{throw Error('blocked');}}),'en');
 assert.equal(UI_LANGUAGE_KEY,'encore-ui-language');
});
