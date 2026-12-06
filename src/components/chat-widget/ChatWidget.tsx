"use client"

import ChatWidgetBubble from "./ChatWidgetBubble"
import ChatWidgetPanel from "./ChatWidgetPanel"
import ChatWidgetFullView from "./ChatWidgetFullView"

export default function ChatWidget() {
  return (
    <>
      <ChatWidgetBubble />
      <ChatWidgetPanel />
      <ChatWidgetFullView />
    </>
  )
}
