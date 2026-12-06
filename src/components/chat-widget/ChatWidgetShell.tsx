"use client"

import ChatWidgetProvider from "./ChatWidgetProvider"
import ChatWidget from "./ChatWidget"

export default function ChatWidgetShell({ children }: { children: React.ReactNode }) {
  return (
    <ChatWidgetProvider>
      {children}
      <ChatWidget />
    </ChatWidgetProvider>
  )
}
