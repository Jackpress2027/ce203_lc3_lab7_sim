import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {title:'Keypad Lab — LC-3 workbench', description:'An interactive LC-3 musical keypad workbench.'};
export default function Layout({children}:{children:React.ReactNode}) { return <html lang="en"><body>{children}</body></html>; }
