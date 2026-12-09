const fenceLine = /^ {0,3}(`{3,}|~{3,})(.*)$/
const slideBreak = /^---[ \t]*$/

export const splitReaderSlides = (source: string) => {
  const body = source.replace(/\r\n?/g, "\n")
  const slides: string[] = []
  let lines: string[] = []
  let fence: string | null = null

  const appendSlide = () => {
    const slide = lines.join("\n")
    if (slide.trim()) slides.push(slide)
    lines = []
  }

  for (const line of body.split("\n")) {
    const match = fenceLine.exec(line)
    if (fence) {
      if (
        match &&
        match[1][0] === fence[0] &&
        match[1].length >= fence.length &&
        /^[ \t]*$/.test(match[2])
      ) {
        fence = null
      }
    } else if (match && (match[1][0] === "~" || !match[2].includes("`"))) {
      fence = match[1]
    } else if (slideBreak.test(line)) {
      appendSlide()
      continue
    }
    lines.push(line)
  }
  appendSlide()
  return slides.length ? slides : [body]
}
