"use client";

import dynamic from "next/dynamic";

const ChatbotWidget = dynamic(
  () =>
    import("@/components/student/chatbot-widget").then(
      (mod) => mod.ChatbotWidget,
    ),
  { ssr: false },
);

export function DynamicChatbotWidget() {
  return <ChatbotWidget />;
}
