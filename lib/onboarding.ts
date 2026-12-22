export function onboardingName(value:string){const name=value.trim();if(!name||name.length>60)throw Error('Enter a username between 1 and 60 characters.');return name;}
