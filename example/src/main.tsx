import {createRoot} from "react-dom/client"
import {Card} from "@backticknotes/plugin-sdk/ui"
import "@backticknotes/plugin-sdk/ui.css"
createRoot(document.getElementById("root")!).render(<Card>Hello from my plugin</Card>)
