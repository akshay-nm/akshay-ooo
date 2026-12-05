import { Bricolage_Grotesque, IBM_Plex_Sans, JetBrains_Mono } from 'next/font/google'

// The home page's type, shared with every page built in its design (the case studies).
export const display = Bricolage_Grotesque({ subsets: ['latin'], axes: ['opsz', 'wdth'], variable: '--font-display' })
export const body = IBM_Plex_Sans({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-body' })
export const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-code' })
export const fontVars = `${display.variable} ${body.variable} ${mono.variable}`
