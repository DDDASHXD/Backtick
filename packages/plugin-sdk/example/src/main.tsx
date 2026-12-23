import { mount } from "@backticknotes/plugin-sdk"
import { createRoot } from "react-dom/client"
import { Card } from "@backticknotes/plugin-sdk/ui"
import "@backticknotes/plugin-sdk/ui.css"
mount((element) => {
  const root = createRoot(element)
  root.render(<Card>Hello from my plugin</Card>)
  return root
})
