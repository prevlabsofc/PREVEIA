'use client'

// TODO-INTEGRACAO: validar textos com o Fernando e checar o Provimento da OAB sobre publicidade.

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { Shield, Zap, Clock, Search, TrendingUp, FileText, Users, ArrowRight, Play, Scale, Target, Moon, Sun, Menu, X } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { PageTransition } from '@/components/motion/PageTransition'

export function LandingHome() {
  const [darkMode, setDarkMode] = useState(true)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  useEffect(() => {
    const saved = localStorage.getItem('theme')
    if (saved === 'light') { setDarkMode(false); return }
    if (saved === 'dark') { setDarkMode(true); return }
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    setDarkMode(prefersDark)
  }, [])
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.remove('light')
      localStorage.setItem('theme', 'dark')
    } else {
      document.documentElement.classList.add('light')
      localStorage.setItem('theme', 'light')
    }
  }, [darkMode])

  return (
    <PageTransition>
    <div className="min-h-screen overflow-x-hidden relative" style={{ color: darkMode ? '#fff' : '#1E1E1E' }}>

      {/* IMAGEM DE FUNDO */}
      <div className="fixed inset-0" style={{ zIndex: 0, backgroundColor: darkMode ? '#050505' : '#F8F8F8', backgroundImage: darkMode ? 'url(/paginainicial.webp)' : 'url(/paginainicial2.webp)', backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }}/>
      <div className="fixed inset-0" style={{ zIndex: 1, background: darkMode ? 'radial-gradient(ellipse 80% 60% at 50% 0%, rgba(5,5,5,0.3) 0%, rgba(5,5,5,0.85) 70%, rgba(5,5,5,0.95) 100%)' : 'radial-gradient(ellipse 80% 60% at 50% 0%, rgba(255,255,255,0.15) 0%, rgba(255,255,255,0.55) 60%, rgba(255,255,255,0.75) 100%)' }}/>

      {/* HEADER */}
      <motion.header initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
        className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between gap-2 px-4 sm:px-6 md:px-10 py-3 md:py-4"
        style={{ background: darkMode ? 'rgba(5,5,5,0.5)' : 'rgba(255,255,255,0.7)', backdropFilter: 'blur(28px) saturate(200%) brightness(1.05)', WebkitBackdropFilter: 'blur(28px) saturate(200%) brightness(1.05)', borderBottom: darkMode ? '1px solid rgba(255,255,255,0.1)' : '1px solid rgba(0,0,0,0.08)', boxShadow: darkMode ? '0 4px 20px rgba(0,0,0,0.25)' : '0 2px 16px rgba(0,0,0,0.05)' }}>
        <span className="text-xl md:text-2xl tracking-tight shrink-0" style={{ fontFamily: "'Playfair Display', Georgia, serif", fontWeight: 700 }}>
          <span style={{ color: darkMode ? '#fff' : '#1E1E1E' }}>Mar</span><span style={{ color: '#D4AF37' }}>ple</span>
        </span>
        <div className="flex items-center gap-1.5 sm:gap-2 md:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setDarkMode(d => !d)}
            aria-label="Alternar tema"
            className="hidden md:flex w-10 h-10 rounded-xl items-center justify-center transition-all hover:bg-white/10"
            style={{ background: darkMode ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)', backdropFilter: 'blur(16px) saturate(180%)', WebkitBackdropFilter: 'blur(16px) saturate(180%)', border: darkMode ? '1px solid rgba(255,255,255,0.15)' : '1px solid rgba(0,0,0,0.1)' }}
          >
            {darkMode ? <Moon size={17} color="#D4AF37"/> : <Sun size={17} color="#D4AF37"/>}
          </button>
          <Link href="/login" prefetch={false} className="px-2.5 sm:px-4 md:px-5 py-2 md:py-2.5 text-xs sm:text-sm font-medium rounded-xl transition-all hover:bg-white/10 whitespace-nowrap"
            style={{ background: darkMode ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)', backdropFilter: 'blur(16px) saturate(180%)', WebkitBackdropFilter: 'blur(16px) saturate(180%)', border: darkMode ? '1px solid rgba(255,255,255,0.15)' : '1px solid rgba(0,0,0,0.12)', boxShadow: darkMode ? 'inset 0 1px 1px rgba(255,255,255,0.08)' : 'none', color: darkMode ? '#fff' : '#1E1E1E' }}>
            Entrar
          </Link>
          <Link href="/registro" prefetch={false} className="px-2.5 sm:px-4 md:px-5 py-2 md:py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-all hover:scale-[1.02] whitespace-nowrap"
            style={{ background: 'linear-gradient(135deg, #D4AF37, #F0D060)', color: '#000', boxShadow: '0 2px 12px rgba(212,175,55,0.28)' }}>
            <span className="md:hidden">Começar</span>
            <span className="hidden md:inline">Começar Agora</span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(o => !o)}
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: darkMode ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)', border: darkMode ? '1px solid rgba(255,255,255,0.15)' : '1px solid rgba(0,0,0,0.1)', color: darkMode ? '#fff' : '#1E1E1E' }}
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </motion.header>

      {mobileMenuOpen && (
        <>
          <button type="button" aria-label="Fechar menu" className="fixed inset-0 z-40 md:hidden bg-black/20" onClick={() => setMobileMenuOpen(false)} />
          <div
            className="fixed z-50 md:hidden right-4 top-[3.25rem] w-52 rounded-2xl p-3 shadow-lg"
            style={{ background: darkMode ? 'rgba(12,12,12,0.92)' : 'rgba(255,255,255,0.95)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)', border: darkMode ? '1px solid rgba(255,255,255,0.12)' : '1px solid rgba(0,0,0,0.08)' }}
          >
            <button
              type="button"
              onClick={() => { setDarkMode(d => !d); setMobileMenuOpen(false) }}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors hover:bg-white/10"
              style={{ color: darkMode ? '#fff' : '#1E1E1E' }}
            >
              {darkMode ? <Moon size={17} color="#D4AF37"/> : <Sun size={17} color="#D4AF37"/>}
              {darkMode ? 'Modo claro' : 'Modo escuro'}
            </button>
          </div>
        </>
      )}

      {/* HERO */}
      <section className="relative z-10 min-h-0 md:min-h-screen flex items-center px-4 sm:px-6 md:px-10 pt-[4.75rem] md:pt-24 pb-8 md:pb-0">
        <div className="w-full max-w-7xl mx-auto">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }} className="max-w-2xl w-full min-w-0">

            <div className="inline-flex max-w-[calc(100vw-2rem)] items-center gap-1.5 px-3 sm:px-4 py-2 rounded-full mb-6 md:mb-8 text-[8px] min-[400px]:text-[9px] md:text-[11px] font-semibold tracking-normal md:tracking-wide whitespace-nowrap"
              style={{ background: 'rgba(212,175,55,0.1)', border: '1px solid rgba(212,175,55,0.3)', color: '#D4AF37' }}>
              <Scale size={11} color="#D4AF37" className="shrink-0"/>
              Inteligência artificial a serviço do Direito
            </div>

            <h1 className="leading-[1.08] mb-7" style={{ fontFamily: "'Playfair Display', Georgia, serif", fontWeight: 700, fontSize: 'clamp(2.6rem,4.8vw,4.2rem)', letterSpacing: '-0.01em' }}>
              <span style={{ color: darkMode ? '#fff' : '#1E1E1E' }}>IA para advogados</span><br/>
              <span style={{ color: darkMode ? '#fff' : '#1E1E1E' }}>previdenciários: do </span><span style={{ color: '#D4AF37' }}>rascunho</span><br/>
              <span style={{ color: darkMode ? '#fff' : '#1E1E1E' }}>da petição à</span><br/>
              <span style={{ color: '#D4AF37' }}>revisão final.</span>
            </h1>

            <p className="text-gray-300 text-base leading-relaxed mb-8 md:mb-10 max-w-lg font-light" style={{ color: darkMode ? undefined : '#5E5E5E' }}>
              Marple é ferramenta de apoio com IA jurídica: rascunhos de peças, organização do escritório e consulta à base de jurisprudências — sempre para o advogado revisar, conferir fontes e assinar.
            </p>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch gap-3 sm:gap-4 mb-10 md:mb-16 w-full max-w-md sm:max-w-none">
              <Link href="/registro" prefetch={false} className="flex items-center justify-center gap-2 w-full sm:w-auto px-6 sm:px-8 py-3.5 sm:py-4 rounded-2xl font-bold text-[15px] transition-all hover:scale-[1.02]"
                style={{ background: 'linear-gradient(135deg, #D4AF37, #F0D060)', color: '#000', boxShadow: '0 4px 16px rgba(212,175,55,0.3)' }}>
                Começar Agora <ArrowRight size={17}/>
              </Link>
              <button type="button" className="flex items-center justify-center gap-2 w-full sm:w-auto px-6 sm:px-8 py-3.5 sm:py-4 rounded-2xl font-medium text-[15px] transition-all hover:bg-white/10"
                style={{ background: darkMode ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)', backdropFilter: 'blur(16px) saturate(180%)', WebkitBackdropFilter: 'blur(16px) saturate(180%)', border: darkMode ? '1px solid rgba(255,255,255,0.15)' : '1px solid rgba(0,0,0,0.12)', boxShadow: darkMode ? 'inset 0 1px 1px rgba(255,255,255,0.08)' : 'none', color: darkMode ? '#fff' : '#1E1E1E' }}>
                Ver Demonstração <Play size={15}/>
              </button>
            </div>
          </motion.div>
        </div>
        <div className="absolute hidden lg:block" style={{ width: 380, height: 380, top: '50%', right: '6%', transform: 'translateY(-50%)' }}>
          <motion.div className="absolute inset-0" animate={{ rotate: 360 }} transition={{ duration: 30, repeat: Infinity, ease: 'linear' }}>
            <motion.div className="absolute" style={{ top: '0%', left: '50%', transform: 'translateX(-50%)' }} animate={{ rotate: -360 }} transition={{ duration: 30, repeat: Infinity, ease: 'linear' }}>
              <GlassCard gold intensity={1.5} style={{ padding: 18, width: 170 }}>
                <div className="text-[11px] mb-1.5 font-medium" style={{ color: darkMode ? '#9ca3af' : '#5E5E5E' }}>Peças com IA</div>
                <div className="text-lg font-bold leading-tight" style={{ color: '#D4AF37', fontFamily: "'Playfair Display', serif" }}>Rascunho para revisar</div>
              </GlassCard>
            </motion.div>
            <motion.div className="absolute" style={{ top: '75%', left: '5%' }} animate={{ rotate: -360 }} transition={{ duration: 30, repeat: Infinity, ease: 'linear' }}>
              <GlassCard gold intensity={1.5} style={{ padding: 18, width: 160 }}>
                <div className="flex items-center gap-1.5 mb-1.5">
                  <Target size={12} color="#D4AF37"/>
                  <span className="text-[11px] font-medium" style={{ color: darkMode ? '#9ca3af' : '#5E5E5E' }}>Fontes</span>
                </div>
                {/* TODO-INTEGRACAO: validar com o Fernando. */}
                <div className="text-lg font-bold leading-tight" style={{ color: '#D4AF37', fontFamily: "'Playfair Display', serif" }}>Para conferir</div>
              </GlassCard>
            </motion.div>
            <motion.div className="absolute" style={{ top: '75%', right: '5%' }} animate={{ rotate: -360 }} transition={{ duration: 30, repeat: Infinity, ease: 'linear' }}>
              <GlassCard gold intensity={1.5} style={{ padding: 18, width: 160 }}>
                <div className="flex items-center gap-1.5 mb-1.5">
                  <Clock size={12} color="#D4AF37"/>
                  <span className="text-[11px] font-medium" style={{ color: darkMode ? '#9ca3af' : '#5E5E5E' }}>Escritório</span>
                </div>
                <div className="text-lg font-bold leading-tight" style={{ color: '#D4AF37', fontFamily: "'Playfair Display', serif" }}>Organização</div>
              </GlassCard>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* FAIXA DE DESTAQUES */}
      <section className="px-4 sm:px-6 md:px-10 pb-10 md:pb-16 mt-2 md:-mt-10 relative z-10">
        <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="max-w-6xl mx-auto">
          <GlassCard intensity={0.65} style={{ padding: 'clamp(16px, 4vw, 36px)' }}>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-12 lg:gap-16">
              {[
                // TODO-INTEGRACAO: validar com o Fernando.
                { icon: Shield, t: 'Dados protegidos', d: 'Conexão protegida (HTTPS) e acesso restrito por conta e escritório.' },
                // TODO-INTEGRACAO: validar com o Fernando.
                { icon: Zap, t: 'IA de apoio', d: 'Cálculos automáticos e indicação de fontes para o advogado conferir.' },
                { icon: Clock, t: 'Ganhe tempo na redação', d: 'Rascunhos e organização do caso para você revisar com calma.' },
              ].map(({ icon: Icon, t, d }) => (
                <div key={t} className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(212,175,55,0.12)', border: '1px solid rgba(212,175,55,0.25)' }}>
                    <Icon size={19} color="#D4AF37"/>
                  </div>
                  <div>
                    <div className="font-bold text-[15px] mb-1.5" style={{ color: darkMode ? '#fff' : '#1E1E1E' }}>{t}</div>
                    <div className="text-[13px] text-gray-400 leading-relaxed" style={{ color: darkMode ? undefined : '#5E5E5E' }}>{d}</div>
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>
        </motion.div>
      </section>

      {/* FUNCIONALIDADES — CARDS INTERATIVOS */}
      <section className="py-12 md:py-20 px-4 sm:px-6 md:px-10 max-w-6xl mx-auto relative z-10">
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-center mb-8 md:mb-14">
          <h2 className="mb-3 text-[1.75rem] md:text-[2.4rem]" style={{ fontFamily: "'Playfair Display', serif", fontWeight: 700, color: darkMode ? '#fff' : '#1E1E1E' }}>
            Tudo que seu escritório <span style={{ color: '#D4AF37' }}>precisa</span>
          </h2>
          <p className="text-gray-400 font-light" style={{ color: darkMode ? undefined : '#5E5E5E' }}>Uma plataforma completa para advogados previdenciaristas</p>
        </motion.div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5">
          {[
            { icon: Search, t: 'Base de jurisprudências', d: 'Consulte e filtre julgados cadastrados na plataforma; confira cada fonte antes de citar na peça.' },
            // TODO-INTEGRACAO: validar com o Fernando.
            { icon: TrendingUp, t: 'Análise assistida', d: 'Apoia a organização de fundamentos e cenários; a decisão é do advogado.' },
            // TODO-INTEGRACAO: validar com o Fernando.
            { icon: FileText, t: 'Peças com IA', d: 'Gere petições com cálculos automáticos e indicação de fontes para o advogado conferir.' },
            { icon: Users, t: 'Gestão Completa', d: 'Organize processos, clientes e tarefas em um só lugar.' },
          ].map(({ icon: Icon, t, d }, i) => (
            <motion.div key={t} initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.1 }}>
              <GlassCard intensity={1.2} style={{ padding: 22, height: '100%' }}>
                <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-5" style={{ background: 'linear-gradient(135deg, rgba(212,175,55,0.18), rgba(212,175,55,0.05))', border: '1px solid rgba(212,175,55,0.3)' }}>
                  <Icon size={22} color="#D4AF37"/>
                </div>
                <h3 className="font-bold mb-2.5 text-[16px]" style={{ color: darkMode ? '#fff' : '#1E1E1E' }}>{t}</h3>
                <p className="text-[13px] text-gray-400 leading-relaxed" style={{ color: darkMode ? undefined : '#5E5E5E' }}>{d}</p>
              </GlassCard>
            </motion.div>
          ))}
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t py-10 text-center relative z-10" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
        <span className="text-xl" style={{ fontFamily: "'Playfair Display', serif", fontWeight: 700 }}>
          <span style={{ color: darkMode ? '#fff' : '#1E1E1E' }}>Mar</span><span style={{ color: '#D4AF37' }}>ple</span>
        </span>
        <p className="text-xs text-gray-500 mt-3">© 2026 Marple · Todos os direitos reservados</p>
        <p className="text-xs mt-2">
          <Link href="/perguntas-frequentes" prefetch={false} className="underline-offset-2 hover:underline" style={{ color: darkMode ? '#9ca3af' : '#6b7280' }}>
            Perguntas frequentes
          </Link>
        </p>
      </footer>
    </div>
    </PageTransition>
  )
}
