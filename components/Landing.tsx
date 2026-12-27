import React, { useEffect } from 'react';
import { trackEvent } from '../lib/monitoring';
import {
  Store,
  ShoppingCart,
  Package,
  Globe,
  Users,
  ReceiptText,
  BarChart3,
  Check,
  ArrowRight,
  QrCode,
  CalendarCheck,
} from 'lucide-react';

interface LandingProps {
  onSignUp: () => void;
  onLogin: () => void;
}

const features = [
  {
    icon: ShoppingCart,
    title: 'PDV rápido',
    description:
      'Registre a venda em segundos no balcão, com os produtos e preços já cadastrados. Sem caderninho, sem conta de cabeça.',
  },
  {
    icon: Package,
    title: 'Estoque sob controle',
    description:
      'Saiba o que tem na prateleira e o que está acabando. Cada venda baixa o estoque automaticamente.',
  },
  {
    icon: Globe,
    title: 'Catálogo online com pedidos',
    description:
      'Sua loja ganha um link próprio com seus produtos. O cliente monta o pedido online e ele cai direto no seu sistema.',
  },
  {
    icon: Users,
    title: 'Cadastro de clientes',
    description:
      'Guarde os dados de quem compra com você e acompanhe o histórico de cada cliente num lugar só.',
  },
  {
    icon: ReceiptText,
    title: 'Histórico de vendas',
    description:
      'Consulte o que foi vendido, quando e por quanto — e desfaça uma venda quando precisar, com senha de administrador.',
  },
  {
    icon: BarChart3,
    title: 'Dashboard do negócio',
    description:
      'Veja o resumo das suas vendas e do movimento da loja para decidir com número, não com achismo.',
  },
];

const steps = [
  {
    title: 'Crie sua conta',
    description: 'Cadastro rápido, sem instalar nada: o Vendeei roda no navegador do celular ou do computador.',
  },
  {
    title: 'Cadastre seus produtos',
    description: 'Monte seu estoque com preços e quantidades. Seu catálogo online nasce junto, com link próprio da sua loja.',
  },
  {
    title: 'Venda e acompanhe',
    description: 'Venda no PDV, receba pedidos pelo catálogo e acompanhe tudo pelo dashboard e pelo histórico.',
  },
];

const faqs = [
  {
    question: 'Preciso instalar algum programa?',
    answer:
      'Não. O Vendeei funciona direto no navegador, no celular ou no computador. É só entrar com seu e-mail e senha.',
  },
  {
    question: 'Como funciona o teste grátis?',
    answer:
      'Você cria a conta e usa o sistema completo por 7 dias, sem pagar nada. Se gostar, continua por R$ 14,90 por mês.',
  },
  {
    question: 'Como pago a assinatura?',
    answer: 'No Pix, direto dentro do sistema. Pagou, a assinatura ativa na hora.',
  },
  {
    question: 'O que é o catálogo online?',
    answer:
      'É uma página da sua loja com seus produtos e preços, num link que você compartilha com seus clientes. Eles fazem o pedido por lá e o pedido aparece no seu Vendeei.',
  },
];

export const Landing: React.FC<LandingProps> = ({ onSignUp, onLogin }) => {
  useEffect(() => {
    trackEvent('landing_view', { once: true });
  }, []);

  return (
    <div className="min-h-screen bg-[#f8fafc] font-sans text-slate-800 relative overflow-hidden">
      {/* Fundo decorativo, mesmo clima da tela de login */}
      <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] bg-emerald-100/40 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-[-30%] right-[-10%] w-[50%] h-[60%] bg-blue-50/50 rounded-full blur-[100px] pointer-events-none" />

      <div className="relative z-10">
        {/* Header */}
        <header className="max-w-6xl mx-auto px-5 sm:px-8 py-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="bg-emerald-500 rounded-xl p-2 shadow-md shadow-emerald-500/20">
              <Store className="text-white" size={22} />
            </div>
            <span className="font-extrabold text-xl tracking-tight text-slate-800 font-vendeei">Vendeei</span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={onLogin}
              className="px-2.5 sm:px-4 py-2.5 rounded-xl font-bold text-slate-700 hover:bg-white hover:shadow-sm transition-all cursor-pointer"
            >
              Entrar
            </button>
            <button
              onClick={onSignUp}
              className="px-3.5 sm:px-5 py-2.5 rounded-xl font-bold whitespace-nowrap bg-emerald-500 text-white shadow-md shadow-emerald-500/25 hover:bg-emerald-600 transition-all active:scale-95 cursor-pointer"
            >
              Começar grátis
            </button>
          </div>
        </header>

        {/* Hero */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-10 sm:pt-16 pb-14 grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <span className="inline-flex items-center gap-2 bg-emerald-50 border border-emerald-100 text-emerald-700 text-xs font-bold px-3 py-1.5 rounded-full mb-6">
              <CalendarCheck size={14} />
              7 dias grátis para testar
            </span>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 font-vendeei leading-[1.08] mb-5">
              Sua loja organizada,{' '}
              <span className="text-emerald-500">vendendo no balcão e online</span>
            </h1>
            <p className="text-lg text-slate-500 font-medium leading-relaxed mb-8 max-w-xl">
              O Vendeei junta PDV, estoque, clientes e catálogo online com pedidos
              num sistema só — feito para o pequeno lojista que não tem tempo
              para sistema complicado.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 mb-6">
              <button
                onClick={onSignUp}
                className="inline-flex items-center justify-center gap-2 px-7 py-4 rounded-2xl font-bold text-lg bg-emerald-500 text-white shadow-lg shadow-emerald-500/25 hover:bg-emerald-600 transition-all active:scale-95 cursor-pointer"
              >
                Testar 7 dias grátis
                <ArrowRight size={20} />
              </button>
              <a
                href="#funcionalidades"
                className="inline-flex items-center justify-center px-7 py-4 rounded-2xl font-bold text-lg bg-white border border-slate-200 text-slate-700 hover:shadow-md transition-all"
              >
                Ver o que ele faz
              </a>
            </div>
            <p className="text-sm text-slate-500 font-medium flex items-center gap-2">
              <QrCode size={16} className="text-emerald-500" />
              Depois do teste, R$ 14,90/mês no Pix. Sem instalar nada.
            </p>
          </div>

          {/* Cartão ilustrativo do que o sistema reúne */}
          <div className="bg-white rounded-[2rem] shadow-[0_20px_60px_-15px_rgba(0,0,0,0.08)] border border-slate-100 p-7 sm:p-9">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-5">
              Tudo num lugar só
            </p>
            <ul className="space-y-4">
              {[
                'Venda no PDV e o estoque baixa sozinho',
                'Catálogo online com link próprio da sua loja',
                'Pedidos do catálogo caindo no sistema',
                'Clientes e histórico de vendas organizados',
                'Dashboard para enxergar o movimento da loja',
              ].map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <span className="bg-emerald-50 text-emerald-600 rounded-full p-1 mt-0.5 shrink-0">
                    <Check size={16} strokeWidth={3} />
                  </span>
                  <span className="font-semibold text-slate-700">{item}</span>
                </li>
              ))}
            </ul>
            <div className="mt-7 pt-6 border-t border-slate-100 flex items-end justify-between">
              <div>
                <p className="text-sm text-slate-500 font-medium">Assinatura mensal</p>
                <p className="text-3xl font-extrabold text-slate-900 font-vendeei">
                  R$ 14,90<span className="text-base font-bold text-slate-400">/mês</span>
                </p>
              </div>
              <span className="bg-emerald-50 text-emerald-700 text-xs font-bold px-3 py-1.5 rounded-full">
                7 dias grátis
              </span>
            </div>
          </div>
        </section>

        {/* Funcionalidades */}
        <section id="funcionalidades" className="max-w-6xl mx-auto px-5 sm:px-8 py-14">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 font-vendeei text-center mb-3">
            O que o Vendeei faz pela sua loja
          </h2>
          <p className="text-slate-500 font-medium text-center max-w-2xl mx-auto mb-10">
            Nada de recurso enfeite: é o básico bem feito para vender, controlar
            o estoque e não perder pedido.
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="bg-white rounded-3xl border border-slate-100 shadow-sm p-7 hover:shadow-md transition-shadow"
              >
                <div className="bg-emerald-50 text-emerald-600 rounded-2xl p-3 w-fit mb-5">
                  <feature.icon size={26} />
                </div>
                <h3 className="text-lg font-extrabold text-slate-800 font-vendeei mb-2">{feature.title}</h3>
                <p className="text-slate-500 font-medium leading-relaxed">{feature.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Como funciona */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 py-14">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 font-vendeei text-center mb-10">
            Começar é simples
          </h2>
          <div className="grid md:grid-cols-3 gap-5">
            {steps.map((step, index) => (
              <div key={step.title} className="bg-white rounded-3xl border border-slate-100 shadow-sm p-7">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-emerald-500 text-white font-extrabold font-vendeei mb-5">
                  {index + 1}
                </span>
                <h3 className="text-lg font-extrabold text-slate-800 font-vendeei mb-2">{step.title}</h3>
                <p className="text-slate-500 font-medium leading-relaxed">{step.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Preço */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 py-14">
          <div className="bg-slate-900 rounded-[2rem] p-8 sm:p-12 grid lg:grid-cols-2 gap-10 items-center shadow-xl">
            <div>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white font-vendeei mb-4">
                Um preço só, sem surpresa
              </h2>
              <p className="text-slate-300 font-medium leading-relaxed">
                Teste o sistema completo por 7 dias. Se fizer sentido para a sua
                loja, continue por R$ 14,90 por mês, pago no Pix dentro do
                próprio sistema.
              </p>
            </div>
            <div className="bg-white rounded-3xl p-7 sm:p-8">
              <p className="text-sm text-slate-500 font-bold uppercase tracking-widest mb-2">Plano mensal</p>
              <p className="text-4xl font-extrabold text-slate-900 font-vendeei mb-5">
                R$ 14,90<span className="text-base font-bold text-slate-400">/mês</span>
              </p>
              <ul className="space-y-3 mb-7">
                {[
                  '7 dias de teste grátis',
                  'PDV, estoque, clientes e histórico',
                  'Catálogo online com pedidos',
                  'Pagamento no Pix, ativação na hora',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-3">
                    <span className="bg-emerald-50 text-emerald-600 rounded-full p-1 mt-0.5 shrink-0">
                      <Check size={14} strokeWidth={3} />
                    </span>
                    <span className="font-semibold text-slate-700">{item}</span>
                  </li>
                ))}
              </ul>
              <button
                onClick={onSignUp}
                className="w-full inline-flex items-center justify-center gap-2 px-7 py-4 rounded-2xl font-bold text-lg bg-emerald-500 text-white shadow-lg shadow-emerald-500/25 hover:bg-emerald-600 transition-all active:scale-95 cursor-pointer"
              >
                Começar o teste grátis
                <ArrowRight size={20} />
              </button>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="max-w-3xl mx-auto px-5 sm:px-8 py-14">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 font-vendeei text-center mb-10">
            Perguntas frequentes
          </h2>
          <div className="space-y-4">
            {faqs.map((faq) => (
              <div key={faq.question} className="bg-white rounded-3xl border border-slate-100 shadow-sm p-7">
                <h3 className="font-extrabold text-slate-800 font-vendeei mb-2">{faq.question}</h3>
                <p className="text-slate-500 font-medium leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>

        {/* CTA final + rodapé */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 pb-16 text-center">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 font-vendeei mb-4">
            Pronto para organizar sua loja?
          </h2>
          <p className="text-slate-500 font-medium mb-8">
            Crie sua conta e teste 7 dias grátis. Depois, R$ 14,90/mês no Pix.
          </p>
          <button
            onClick={onSignUp}
            className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl font-bold text-lg bg-emerald-500 text-white shadow-lg shadow-emerald-500/25 hover:bg-emerald-600 transition-all active:scale-95 cursor-pointer"
          >
            Criar minha conta grátis
            <ArrowRight size={20} />
          </button>
        </section>

        <footer className="border-t border-slate-200/70">
          <div className="max-w-6xl mx-auto px-5 sm:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="bg-emerald-500 rounded-lg p-1.5">
                <Store className="text-white" size={16} />
              </div>
              <span className="font-extrabold tracking-tight text-slate-800 font-vendeei">Vendeei</span>
            </div>
            <p className="text-sm text-slate-500 font-medium">2026 – © Todos os direitos reservados</p>
            <button
              onClick={onLogin}
              className="text-sm font-bold text-slate-600 hover:text-emerald-600 transition-colors cursor-pointer"
            >
              Já sou cliente, entrar
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
