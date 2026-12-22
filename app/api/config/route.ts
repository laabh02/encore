import {settings,isConfigured,json} from '../../../lib/server';
export async function GET(){const c=settings();return json({configured:isConfigured(),supabaseUrl:c.supabaseUrl,supabaseKey:c.supabaseKey});}
