"use client";
import { useLocale } from "next-intl";
export default function ErrorPage({reset}:{error:Error&{digest?:string};reset:()=>void}){const en=useLocale()==="en";return <div className="page-state" role="alert"><h1>{en?"Content could not be loaded":"内容暂时无法加载"}</h1><p>{en?"Try again in a moment. If this continues, contact the site owner.":"请稍后重试。若问题持续，请联系站点维护者。"}</p><button type="button" className="button" onClick={reset}>{en?"Try again":"重试"}</button></div>;}
