import type {ComponentProps} from "react"
export function Button({variant="primary",className="",...props}:ComponentProps<"button">&{variant?:"primary"|"outline"|"ghost"}){
 return <button className={`bt-button bt-${variant} ${className}`} {...props}/>
}
export function Input({className="",...props}:ComponentProps<"input">){
 return <input className={"bt-input "+className} {...props}/>
}
export function Card({className="",...props}:ComponentProps<"section">){
 return <section className={"bt-card "+className} {...props}/>
}
