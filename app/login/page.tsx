import type {Metadata} from 'next';
import {LoginPage} from '../../components/login-page';
export const metadata:Metadata={title:'Join the room — Encore'};
export default function Login(){return <LoginPage/>;}
