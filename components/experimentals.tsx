"use client"

import { createContext, useContext } from "react"
import { defaultExperimentals } from "@/lib/experimentals"

export const ExperimentalsContext = createContext(defaultExperimentals)
export const useExperimentals = () => useContext(ExperimentalsContext)
