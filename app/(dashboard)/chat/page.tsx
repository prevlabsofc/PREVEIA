'use client'

import { Suspense } from 'react'
import { ChatInternoApp } from '@/components/chat/ChatInternoApp'
import { PageContainer } from '@/components/layout/PageContainer'

function ChatFallback() {
  return (
    <PageContainer variant="app" title={<span className="text-gradient-gold">Chat Interno</span>}>
      <div className="flex-1 flex items-center justify-center">
        <div
          className="w-8 h-8 rounded-full border-2 animate-spin"
          style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}
        />
      </div>
    </PageContainer>
  )
}

export default function ChatPage() {
  return (
    <Suspense fallback={<ChatFallback />}>
      <ChatInternoApp />
    </Suspense>
  )
}
