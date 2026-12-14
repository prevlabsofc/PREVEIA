'use client'

import { Suspense } from 'react'
import { ChatInternoApp } from '@/components/chat/ChatInternoApp'
import { PageContainer } from '@/components/layout/PageContainer'
import { FadeUp } from '@/components/motion/Stagger'
import { MiniTourOnMount } from '@/components/tutorial/MiniTourOnMount'

function ChatFallback() {
  return (
    <PageContainer variant="app" hideBack>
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
    <FadeUp
      index={0}
      className="flex flex-col flex-1 min-h-0 w-full h-full max-h-full self-stretch"
      style={{ minHeight: 0 }}
    >
      <MiniTourOnMount id="chat" delayMs={1100} />
      <Suspense fallback={<ChatFallback />}>
        <ChatInternoApp />
      </Suspense>
    </FadeUp>
  )
}
