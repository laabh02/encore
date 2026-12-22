import {settings,isConfigured,service,json} from '../../../../lib/server';
import {receiveMediaWebhook} from '../../../../lib/media-service';
export async function POST(request:Request){if(!isConfigured())return json({error:'Services not configured'},503);return receiveMediaWebhook(request,service(),settings());}
