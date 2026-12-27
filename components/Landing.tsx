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
  MessageCircle,
  BellRing,
  FileSpreadsheet,
  Smartphone,
  ShieldCheck,
  TrendingUp,
  AlertTriangle,
  ChevronDown,
  LayoutDashboard,
  Wallet,
  Send,
  ClipboardList,
  MousePointerClick,
  PackageCheck,
  Search,
} from 'lucide-react';

interface LandingProps {
  onSignUp: () => void;
  onLogin: () => void;
}

/* ------------------------------------------------------------------ */
/*  Conteúdo — só fatos reais do produto, sem número inventado         */
/* ------------------------------------------------------------------ */

const featureStrip = [
  { icon: ShoppingCart, label: 'PDV no balcão' },
  { icon: Package, label: 'Estoque controlado' },
  { icon: Globe, label: 'Catálogo online' },
  { icon: MessageCircle, label: 'Pedido no WhatsApp' },
  { icon: Users, label: 'Clientes' },
  { icon: BarChart3, label: 'Relatórios' },
  { icon: FileSpreadsheet, label: 'Planilha entra e sai' },
];

const pains = [
  {
    title: 'O caderninho não avisa nada',
    description:
      'Produto acaba no meio do dia, cliente pede pelo WhatsApp e o pedido se perde na conversa, e no fim do mês ninguém sabe quanto vendeu de verdade.',
  },
  {
    title: 'Sistema grande é caro e complicado',
    description:
      'Você não precisa de um ERP de empresa grande. Precisa vender, controlar o estoque e receber pedido sem travar a loja.',
  },
  {
    title: 'O Vendeei resolve o básico, bem feito',
    description:
      'PDV, estoque, clientes, catálogo online e relatórios num lugar só, no celular ou no computador, por R$ 14,90/mês.',
  },
];

const steps = [
  {
    icon: ClipboardList,
    title: 'Cadastre ou importe seus produtos',
    description:
      'Monte o estoque na mão ou importe de uma planilha de uma vez. Preço, quantidade e foto, tudo organizado.',
  },
  {
    icon: ShoppingCart,
    title: 'Venda no balcão e pelo catálogo',
    description:
      'No PDV, a venda baixa o estoque sozinha. Online, o cliente monta o pedido no link da sua loja e ele chega no seu WhatsApp.',
  },
  {
    icon: TrendingUp,
    title: 'Acompanhe a loja sem achismo',
    description:
      'Dashboard, histórico de vendas e aviso de estoque baixo para você decidir com número, não com impressão.',
  },
];

const features = [
  {
    icon: ShoppingCart,
    title: 'PDV rápido',
    description:
      'Venda em segundos no balcão, com produto e preço já cadastrados. Desconto, taxa de cartão e troco calculados na hora.',
  },
  {
    icon: Package,
    title: 'Estoque sob controle',
    description:
      'Cada venda baixa o estoque automaticamente e o sistema avisa quando um produto está acabando, antes de faltar.',
  },
  {
    icon: Globe,
    title: 'Catálogo online da sua loja',
    description:
      'Um link próprio com seus produtos e preços para compartilhar. O cliente monta o pedido e envia para o seu WhatsApp com um toque.',
  },
  {
    icon: Users,
    title: 'Clientes organizados',
    description:
      'Cadastro de quem compra com você, com histórico e total de compras, para atender bem e vender de novo.',
  },
  {
    icon: ReceiptText,
    title: 'Histórico de vendas',
    description:
      'Consulte o que foi vendido, quando e por quanto. Precisou desfazer uma venda? Dá, com senha de administrador.',
  },
  {
    icon: BarChart3,
    title: 'Dashboard do negócio',
    description:
      'Resumo do movimento da loja em tempo real: vendas, pedidos e o que está girando, sem montar planilha na mão.',
  },
  {
    icon: FileSpreadsheet,
    title: 'Planilha entra, planilha sai',
    description:
      'Importe produtos de uma planilha para começar rápido e exporte produtos, clientes e vendas quando quiser. Seus dados são seus.',
  },
  {
    icon: BellRing,
    title: 'Avisos que importam',
    description:
      'Estoque baixo, teste acabando e assinatura perto de vencer: o sistema avisa dentro da tela, sem você precisar lembrar.',
  },
];

const planIncludes = [
  'PDV, estoque, clientes e histórico de vendas',
  'Catálogo online com link próprio da loja',
  'Pedidos do catálogo no seu WhatsApp',
  'Importação e exportação em planilha',
  'Avisos de estoque baixo e de vencimento',
  'Funciona no celular e no computador',
];

const faqs = [
  {
    question: 'Preciso instalar algum programa?',
    answer:
      'Não. O Vendeei funciona direto no navegador, no celular ou no computador. É só criar a conta e entrar com seu e-mail e senha.',
  },
  {
    question: 'Como funciona o teste grátis?',
    answer:
      'Você cria a conta e usa o sistema completo por 7 dias, sem pagar nada e sem cadastrar cartão. Se gostar, continua por R$ 14,90 por mês.',
  },
  {
    question: 'Como pago a assinatura?',
    answer:
      'No Pix, direto dentro do sistema. Assim que o pagamento é confirmado, a assinatura é liberada automaticamente por 30 dias.',
  },
  {
    question: 'Tem fidelidade? Posso cancelar?',
    answer:
      'Não tem fidelidade nem multa. A assinatura é mensal: se não quiser continuar, é só não renovar. Seu acesso segue valendo até o fim do período já pago.',
  },
  {
    question: 'Como funciona o catálogo online?',
    answer:
      'Sua loja ganha um link próprio com seus produtos e preços. Você compartilha o link, o cliente monta o pedido e, com um toque, envia o pedido completo para o WhatsApp da loja. O pedido também fica registrado no sistema.',
  },
  {
    question: 'Meus dados ficam presos no sistema?',
    answer:
      'Não. Você exporta produtos, clientes e vendas em planilha quando quiser, direto das telas do sistema. Os dados da sua loja são seus.',
  },
  {
    question: 'Funciona no celular?',
    answer:
      'Sim. O Vendeei foi feito para funcionar bem no navegador do celular e do computador, então dá para vender e acompanhar a loja de onde você estiver.',
  },
];

/* ------------------------------------------------------------------ */
/*  Peças visuais                                                      */
/* ------------------------------------------------------------------ */

const Logo: React.FC<{ dark?: boolean }> = ({ dark }) => (
  <span className="inline-flex items-center gap-2.5">
    <span className="bg-gradient-to-br from-emerald-400 to-emerald-600 rounded-xl p-2 shadow-md shadow-emerald-500/25">
      <Store className="text-white" size={22} aria-hidden />
    </span>
    <span
      className={`font-extrabold text-xl tracking-tight font-vendeei ${
        dark ? 'text-white' : 'text-slate-900'
      }`}
    >
      Vendeei
    </span>
  </span>
);

const PrimaryCta: React.FC<{
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}> = ({ onClick, children, className = '' }) => (
  <button
    onClick={onClick}
    className={`inline-flex items-center justify-center gap-2 px-7 py-4 rounded-2xl font-bold text-lg bg-emerald-500 text-white shadow-lg shadow-emerald-500/30 hover:bg-emerald-600 hover:shadow-xl hover:shadow-emerald-500/30 hover:-translate-y-0.5 transition-all active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/40 ${className}`}
  >
    {children}
    <ArrowRight size={20} aria-hidden />
  </button>
);

/** Prévia ilustrativa do painel, construída em CSS/JSX (dados de exemplo). */
const DashboardMock: React.FC = () => (
  <div className="relative" aria-hidden="true">
    <div className="absolute -inset-6 bg-gradient-to-tr from-emerald-200/50 via-emerald-100/30 to-blue-100/40 rounded-[2.5rem] blur-2xl" />
    <div className="relative bg-white rounded-[1.75rem] shadow-[0_30px_80px_-20px_rgba(15,23,42,0.25)] border border-slate-100 overflow-hidden">
      {/* Barra da janela */}
      <div className="flex items-center gap-2 px-5 py-3.5 border-b border-slate-100 bg-slate-50/80">
        <span className="w-3 h-3 rounded-full bg-rose-300" />
        <span className="w-3 h-3 rounded-full bg-amber-300" />
        <span className="w-3 h-3 rounded-full bg-emerald-400" />
        <span className="ml-3 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 bg-white border border-slate-200 rounded-full px-3 py-1">
          <ShieldCheck size={12} className="text-emerald-500" />
          vendeei.com.br
        </span>
      </div>

      <div className="grid grid-cols-[3.25rem_1fr] sm:grid-cols-[9.5rem_1fr]">
        {/* Menu lateral */}
        <div className="bg-slate-900 text-slate-300 px-3 py-5 space-y-1.5">
          <div className="flex items-center gap-2 px-2 pb-4">
            <span className="bg-emerald-500 rounded-lg p-1.5 shrink-0">
              <Store className="text-white" size={14} />
            </span>
            <span className="hidden sm:block font-extrabold text-white text-sm font-vendeei">Vendeei</span>
          </div>
          {[
            { icon: LayoutDashboard, label: 'Painel', active: true },
            { icon: ShoppingCart, label: 'PDV', active: false },
            { icon: Package, label: 'Estoque', active: false },
            { icon: Globe, label: 'Catálogo', active: false },
            { icon: Users, label: 'Clientes', active: false },
            { icon: BarChart3, label: 'Relatórios', active: false },
          ].map((item) => (
            <div
              key={item.label}
              className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-semibold ${
                item.active ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/30' : 'text-slate-400'
              }`}
            >
              <item.icon size={16} className="shrink-0" />
              <span className="hidden sm:block">{item.label}</span>
            </div>
          ))}
        </div>

        {/* Conteúdo */}
        <div className="p-4 sm:p-6 bg-[#f8fafc]">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <p className="font-extrabold text-slate-900 font-vendeei leading-tight">Bom dia, loja!</p>
              <p className="text-xs text-slate-400 font-medium">Resumo do movimento de hoje</p>
            </div>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 bg-white border border-slate-200 rounded-full px-3 py-1.5">
              <Search size={12} /> Buscar produto
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 mb-4">
            {[
              { label: 'Vendas de hoje', value: 'R$ 486,30' },
              { label: 'Pedidos', value: '23' },
              { label: 'Ticket médio', value: 'R$ 21,14' },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-3 sm:p-4">
                <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wide text-slate-400 leading-tight">
                  {kpi.label}
                </p>
                <p className="font-extrabold text-slate-900 font-vendeei text-[15px] sm:text-lg mt-1 whitespace-nowrap">{kpi.value}</p>
              </div>
            ))}
          </div>

          <div className="grid sm:grid-cols-5 gap-3">
            {/* Gráfico de barras em CSS */}
            <div className="sm:col-span-3 bg-white rounded-2xl border border-slate-100 shadow-sm p-4">
              <p className="text-xs font-bold text-slate-500 mb-3">Vendas da semana</p>
              <div className="flex items-end gap-2 h-24 border-b border-slate-100">
                {[34, 48, 40, 62, 54, 80, 68].map((h, i) => (
                  <div
                    key={i}
                    className={`flex-1 rounded-t-lg ${i === 5 ? 'bg-emerald-500' : 'bg-emerald-200'}`}
                    style={{ height: `${h}px` }}
                  />
                ))}
              </div>
              <div className="flex gap-2 mt-1.5">
                {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((d, i) => (
                  <span key={i} className="flex-1 text-center text-[9px] font-bold text-slate-400">{d}</span>
                ))}
              </div>
            </div>

            {/* Últimas vendas */}
            <div className="sm:col-span-2 bg-white rounded-2xl border border-slate-100 shadow-sm p-4">
              <p className="text-xs font-bold text-slate-500 mb-3">Últimas vendas</p>
              <ul className="space-y-2.5">
                {[
                  { item: 'Café 500g', value: 'R$ 18,90' },
                  { item: 'Açúcar 1kg', value: 'R$ 5,49' },
                  { item: 'Leite 1L', value: 'R$ 6,29' },
                  { item: 'Pão forma', value: 'R$ 8,99' },
                ].map((sale) => (
                  <li key={sale.item} className="flex items-baseline justify-between gap-2 text-[12.5px] leading-snug">
                    <span className="font-medium text-slate-600 whitespace-nowrap">{sale.item}</span>
                    <span className="font-bold text-slate-800 whitespace-nowrap">{sale.value}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <p className="text-[10px] text-slate-400 font-medium mt-3 text-right">
            Tela ilustrativa, com dados de exemplo.
          </p>
        </div>
      </div>
    </div>

    {/* Cartões flutuantes */}
    <div className="absolute -left-3 sm:-left-8 -bottom-6 bg-white rounded-2xl shadow-[0_16px_40px_-12px_rgba(15,23,42,0.3)] border border-slate-100 px-4 py-3 flex items-center gap-3 lv2-float">
      <span className="bg-emerald-500 text-white rounded-xl p-2 shrink-0">
        <MessageCircle size={18} />
      </span>
      <span>
        <span className="block text-[13px] font-extrabold text-slate-800 leading-tight">
          Novo pedido pelo catálogo
        </span>
        <span className="block text-xs text-slate-400 font-medium">Chegou no WhatsApp da loja</span>
      </span>
    </div>
    <div className="absolute -right-2 sm:-right-6 -top-5 bg-white rounded-2xl shadow-[0_16px_40px_-12px_rgba(15,23,42,0.3)] border border-slate-100 px-4 py-3 hidden sm:flex items-center gap-3 lv2-float-delayed">
      <span className="bg-amber-100 text-amber-600 rounded-xl p-2 shrink-0">
        <AlertTriangle size={18} />
      </span>
      <span>
        <span className="block text-[13px] font-extrabold text-slate-800 leading-tight">Estoque baixo</span>
        <span className="block text-xs text-slate-400 font-medium">3 produtos acabando</span>
      </span>
    </div>
  </div>
);

/** Celular com o catálogo da loja (ilustrativo). */
const CatalogPhoneMock: React.FC = () => (
  <div
    className="relative mx-auto w-[15.5rem] max-w-full bg-slate-900 rounded-[2.4rem] p-2.5 shadow-[0_30px_70px_-20px_rgba(0,0,0,0.55)]"
    aria-hidden="true"
  >
    <div className="bg-[#f8fafc] rounded-[1.9rem] overflow-hidden">
      <div className="bg-gradient-to-br from-emerald-500 to-emerald-600 px-5 pt-6 pb-5 text-white">
        <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-100">Catálogo online</p>
        <p className="font-extrabold text-lg font-vendeei leading-tight mt-0.5">Mercearia da Esquina</p>
        <p className="text-xs text-emerald-100 font-medium mt-1">Monte seu pedido e envie pra loja</p>
      </div>
      <div className="p-4 space-y-2.5">
        {[
          { name: 'Café torrado 500g', price: 'R$ 18,90', qty: '2' },
          { name: 'Leite integral 1L', price: 'R$ 6,29', qty: '1' },
          { name: 'Pão de forma', price: 'R$ 8,99', qty: '1' },
        ].map((product) => (
          <div
            key={product.name}
            className="bg-white rounded-2xl border border-slate-100 shadow-sm px-3.5 py-3 flex items-center justify-between gap-2"
          >
            <span>
              <span className="block text-[13px] font-bold text-slate-800 leading-tight">{product.name}</span>
              <span className="block text-xs font-semibold text-emerald-600">{product.price}</span>
            </span>
            <span className="bg-emerald-50 text-emerald-700 text-xs font-extrabold rounded-full w-6 h-6 inline-flex items-center justify-center shrink-0">
              {product.qty}
            </span>
          </div>
        ))}
        <div className="pt-1.5">
          <div className="flex items-center justify-between text-sm px-1 mb-2.5">
            <span className="font-semibold text-slate-500">Total do pedido</span>
            <span className="font-extrabold text-slate-900 font-vendeei">R$ 53,08</span>
          </div>
          <div className="bg-emerald-500 text-white rounded-2xl py-3.5 flex items-center justify-center gap-2 font-bold text-sm shadow-md shadow-emerald-500/30">
            <Send size={16} />
            Enviar no WhatsApp
          </div>
          <p className="text-[10px] text-slate-400 font-medium text-center mt-2.5">
            Tela ilustrativa, com dados de exemplo.
          </p>
        </div>
      </div>
    </div>
  </div>
);

/* ------------------------------------------------------------------ */
/*  Página                                                             */
/* ------------------------------------------------------------------ */

export const Landing: React.FC<LandingProps> = ({ onSignUp, onLogin }) => {
  useEffect(() => {
    trackEvent('landing_view', { once: true });
  }, []);

  // Entrada suave das seções ao rolar (sem biblioteca).
  useEffect(() => {
    const elements = document.querySelectorAll('.lv2-reveal');
    if (!('IntersectionObserver' in window)) {
      elements.forEach((el) => el.classList.add('lv2-in'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('lv2-in');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const navLinkClass =
    'px-3 py-2 rounded-lg font-semibold text-slate-600 hover:text-emerald-600 hover:bg-emerald-50 transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/30';

  return (
    <div className="min-h-screen bg-[#f7faf8] font-sans text-slate-800 overflow-x-clip">
      <style>{`
        html { scroll-behavior: smooth; }
        .lv2-reveal { opacity: 0; transform: translateY(22px); transition: opacity .7s ease, transform .7s cubic-bezier(.16,1,.3,1); }
        .lv2-reveal.lv2-in { opacity: 1; transform: none; }
        @keyframes lv2-float { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-7px); } }
        .lv2-float { animation: lv2-float 5s ease-in-out infinite; }
        .lv2-float-delayed { animation: lv2-float 6s ease-in-out 1.2s infinite; }
        .lv2-dots { background-image: radial-gradient(rgba(16,185,129,.16) 1.5px, transparent 1.5px); background-size: 22px 22px; }
        @media (prefers-reduced-motion: reduce) {
          html { scroll-behavior: auto; }
          .lv2-reveal { opacity: 1; transform: none; transition: none; }
          .lv2-float, .lv2-float-delayed { animation: none; }
        }
      `}</style>

      {/* Header fixo */}
      <header className="fixed inset-x-0 top-0 z-50 bg-white/85 backdrop-blur-md border-b border-slate-200/60">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-[4.25rem] flex items-center justify-between gap-3">
          <a href="#inicio" aria-label="Vendeei — voltar ao início" className="rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/30">
            <Logo />
          </a>
          <nav className="hidden lg:flex items-center gap-1" aria-label="Seções da página">
            <a href="#funcionalidades" className={navLinkClass}>Funcionalidades</a>
            <a href="#como-funciona" className={navLinkClass}>Como funciona</a>
            <a href="#catalogo" className={navLinkClass}>Catálogo</a>
            <a href="#preco" className={navLinkClass}>Preço</a>
            <a href="#duvidas" className={navLinkClass}>Dúvidas</a>
          </nav>
          <div className="flex items-center gap-1.5 sm:gap-3">
            <button
              onClick={onLogin}
              className="px-3 sm:px-4 py-2.5 rounded-xl font-bold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/30"
            >
              Entrar
            </button>
            <button
              onClick={onSignUp}
              className="px-4 sm:px-5 py-2.5 rounded-xl font-bold whitespace-nowrap bg-emerald-500 text-white shadow-md shadow-emerald-500/25 hover:bg-emerald-600 transition-all active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/40"
            >
              Começar grátis
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section id="inicio" className="relative pt-[4.25rem] overflow-hidden">
        <div className="absolute top-[-25%] left-[-12%] w-[55%] h-[70%] bg-emerald-200/40 rounded-full blur-[130px] pointer-events-none" aria-hidden />
        <div className="absolute top-[10%] right-[-15%] w-[45%] h-[60%] bg-blue-100/50 rounded-full blur-[110px] pointer-events-none" aria-hidden />
        <div className="absolute inset-0 lv2-dots opacity-40 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent)] pointer-events-none" aria-hidden />

        <div className="relative max-w-6xl mx-auto px-5 sm:px-8 pt-12 sm:pt-20 pb-20 sm:pb-24 grid lg:grid-cols-2 gap-14 lg:gap-10 items-center">
          <div className="lv2-reveal">
            <span className="inline-flex items-center gap-2 bg-white border border-emerald-200 text-emerald-700 text-xs font-bold px-3.5 py-1.5 rounded-full shadow-sm mb-6">
              <CalendarCheck size={14} aria-hidden />
              7 dias grátis · sem cartão para testar
            </span>
            <h1 className="text-[2.6rem] leading-[1.05] sm:text-6xl font-extrabold tracking-tight text-slate-900 font-vendeei mb-5">
              Sua loja organizada,{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-500 to-teal-500">
                vendendo no balcão e online
              </span>
            </h1>
            <p className="text-lg sm:text-xl text-slate-500 font-medium leading-relaxed mb-8 max-w-xl">
              PDV, estoque, clientes e catálogo online com pedido no WhatsApp,
              num sistema só — feito para o pequeno lojista que não tem tempo
              para sistema complicado.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 mb-6">
              <PrimaryCta onClick={onSignUp}>Testar 7 dias grátis</PrimaryCta>
              <a
                href="#como-funciona"
                className="inline-flex items-center justify-center px-7 py-4 rounded-2xl font-bold text-lg bg-white border border-slate-200 text-slate-700 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/30"
              >
                Ver como funciona
              </a>
            </div>
            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-slate-500">
              <li className="inline-flex items-center gap-1.5">
                <QrCode size={16} className="text-emerald-500" aria-hidden />
                Depois, R$ 14,90/mês no Pix
              </li>
              <li className="inline-flex items-center gap-1.5">
                <Smartphone size={16} className="text-emerald-500" aria-hidden />
                Sem instalar nada
              </li>
              <li className="inline-flex items-center gap-1.5">
                <Wallet size={16} className="text-emerald-500" aria-hidden />
                Sem fidelidade
              </li>
            </ul>
          </div>

          <div className="lv2-reveal px-1 sm:px-4 lg:px-0 pb-8 lg:pb-4">
            <DashboardMock />
          </div>
        </div>

        {/* Faixa de funcionalidades */}
        <div className="relative border-y border-slate-200/70 bg-white/70 backdrop-blur">
          <ul className="max-w-6xl mx-auto px-5 sm:px-8 py-5 flex flex-wrap items-center justify-center gap-x-7 gap-y-3">
            {featureStrip.map((item) => (
              <li key={item.label} className="inline-flex items-center gap-2 font-bold text-slate-600 text-sm">
                <item.icon size={18} className="text-emerald-500" aria-hidden />
                {item.label}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Problema → solução */}
      <section className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-20">
        <div className="lv2-reveal max-w-2xl mx-auto text-center mb-10">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 font-vendeei mb-3">
            Chega de tocar a loja no caderninho
          </h2>
          <p className="text-slate-500 font-medium text-lg">
            Se a sua loja ainda depende de papel, conversa solta no WhatsApp e
            conta de cabeça, o Vendeei foi feito para você.
          </p>
        </div>
        <div className="grid md:grid-cols-3 gap-5">
          {pains.map((pain, index) => (
            <article
              key={pain.title}
              className={`lv2-reveal rounded-3xl p-7 border shadow-sm ${
                index === 2
                  ? 'bg-gradient-to-br from-emerald-500 to-teal-600 border-emerald-500 text-white shadow-lg shadow-emerald-500/25'
                  : 'bg-white border-slate-100'
              }`}
            >
              <h3 className={`text-lg font-extrabold font-vendeei mb-2 ${index === 2 ? 'text-white' : 'text-slate-800'}`}>
                {pain.title}
              </h3>
              <p className={`font-medium leading-relaxed ${index === 2 ? 'text-emerald-50' : 'text-slate-500'}`}>
                {pain.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Como funciona */}
      <section id="como-funciona" className="bg-white border-y border-slate-200/60 scroll-mt-20">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-20">
          <div className="lv2-reveal max-w-2xl mx-auto text-center mb-12">
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-emerald-600 mb-3">Como funciona</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 font-vendeei">
              Da conta criada à primeira venda, em 3 passos
            </h2>
          </div>
          <div className="relative grid md:grid-cols-3 gap-8 md:gap-5">
            <div className="hidden md:block absolute top-8 left-[18%] right-[18%] border-t-2 border-dashed border-emerald-200" aria-hidden />
            {steps.map((step, index) => (
              <article key={step.title} className="lv2-reveal relative text-center px-2">
                <div className="relative mx-auto w-16 h-16 rounded-3xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shadow-sm mb-5">
                  <step.icon size={28} aria-hidden />
                  <span className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-emerald-500 text-white text-sm font-extrabold font-vendeei inline-flex items-center justify-center shadow-md shadow-emerald-500/30">
                    {index + 1}
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-slate-800 font-vendeei mb-2">{step.title}</h3>
                <p className="text-slate-500 font-medium leading-relaxed max-w-sm mx-auto">{step.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Catálogo + WhatsApp */}
      <section id="catalogo" className="relative bg-slate-900 overflow-hidden scroll-mt-20">
        <div className="absolute top-[-30%] right-[-10%] w-[50%] h-[80%] bg-emerald-500/20 rounded-full blur-[130px] pointer-events-none" aria-hidden />
        <div className="absolute bottom-[-40%] left-[-10%] w-[45%] h-[70%] bg-teal-400/10 rounded-full blur-[120px] pointer-events-none" aria-hidden />
        <div className="relative max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24 grid lg:grid-cols-2 gap-14 items-center">
          <div className="lv2-reveal order-2 lg:order-1 relative">
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[26rem] h-[26rem] max-w-full rounded-full border border-emerald-400/15 pointer-events-none" aria-hidden />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[19rem] h-[19rem] max-w-full rounded-full bg-emerald-500/10 blur-2xl pointer-events-none" aria-hidden />
            <CatalogPhoneMock />
            <div className="hidden lg:block absolute right-0 xl:-right-4 top-16 w-60 rotate-2 bg-white rounded-3xl rounded-bl-md shadow-2xl p-4 lv2-float" aria-hidden="true">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-600 mb-1.5">
                Novo pedido · catálogo
              </p>
              <p className="text-[13px] font-medium text-slate-600 leading-relaxed">
                2× Café torrado 500g
                <br />
                1× Leite integral 1L
                <br />
                1× Pão de forma
              </p>
              <p className="text-sm font-extrabold text-slate-900 font-vendeei mt-2 pt-2 border-t border-slate-100">
                Total: R$ 53,08
              </p>
            </div>
          </div>
          <div className="lv2-reveal order-1 lg:order-2">
            <span className="inline-flex items-center gap-2 bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-bold px-3.5 py-1.5 rounded-full mb-6">
              <MessageCircle size={14} aria-hidden />
              Catálogo online + WhatsApp
            </span>
            <h2 className="text-3xl sm:text-[2.6rem] leading-[1.12] font-extrabold tracking-tight text-white font-vendeei mb-5">
              O cliente monta o pedido. Ele cai no seu WhatsApp, completinho.
            </h2>
            <p className="text-lg text-slate-300 font-medium leading-relaxed mb-8">
              Nada de pedido picado em dez mensagens. Sua loja ganha um link
              próprio com produtos e preços; o cliente escolhe, confirma e o
              pedido chega organizado — e ainda fica registrado no sistema.
            </p>
            <ol className="space-y-5 mb-9">
              {[
                {
                  icon: Globe,
                  title: 'Você compartilha o link da loja',
                  description: 'No status, na bio, no balcão. O catálogo nasce dos produtos que você já cadastrou.',
                },
                {
                  icon: MousePointerClick,
                  title: 'O cliente monta o pedido',
                  description: 'Escolhe os itens e as quantidades vendo o total, sem precisar te chamar para perguntar preço.',
                },
                {
                  icon: PackageCheck,
                  title: 'O pedido chega pronto para separar',
                  description: 'Itens, quantidades e total no seu WhatsApp e no sistema, com o estoque conferido pelo servidor.',
                },
              ].map((item) => (
                <li key={item.title} className="flex gap-4">
                  <span className="bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 rounded-2xl p-3 h-fit shrink-0">
                    <item.icon size={22} aria-hidden />
                  </span>
                  <span>
                    <span className="block font-extrabold text-white font-vendeei">{item.title}</span>
                    <span className="block text-slate-400 font-medium leading-relaxed mt-0.5">{item.description}</span>
                  </span>
                </li>
              ))}
            </ol>
            <PrimaryCta onClick={onSignUp}>Criar meu catálogo grátis</PrimaryCta>
          </div>
        </div>
      </section>

      {/* Funcionalidades */}
      <section id="funcionalidades" className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-20 scroll-mt-20">
        <div className="lv2-reveal max-w-2xl mx-auto text-center mb-12">
          <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-emerald-600 mb-3">Funcionalidades</p>
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 font-vendeei mb-3">
            Tudo que a sua loja usa, num lugar só
          </h2>
          <p className="text-slate-500 font-medium text-lg">
            Nada de recurso enfeite: é o básico bem feito para vender,
            controlar o estoque e não perder pedido.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {features.map((feature) => (
            <article
              key={feature.title}
              className="lv2-reveal group bg-white rounded-3xl border border-slate-100 shadow-sm p-6 hover:shadow-lg hover:shadow-emerald-500/5 hover:-translate-y-1 hover:border-emerald-100 transition-all"
            >
              <div className="bg-emerald-50 text-emerald-600 rounded-2xl p-3 w-fit mb-4 group-hover:bg-emerald-500 group-hover:text-white transition-colors">
                <feature.icon size={24} aria-hidden />
              </div>
              <h3 className="font-extrabold text-slate-800 font-vendeei mb-1.5">{feature.title}</h3>
              <p className="text-slate-500 font-medium leading-relaxed text-[15px]">{feature.description}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Preço */}
      <section id="preco" className="bg-white border-y border-slate-200/60 scroll-mt-20">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-20">
          <div className="lv2-reveal relative bg-slate-900 rounded-[2rem] overflow-hidden shadow-2xl">
            <div className="absolute top-[-40%] right-[-5%] w-[45%] h-[90%] bg-emerald-500/25 rounded-full blur-[110px] pointer-events-none" aria-hidden />
            <div className="relative grid lg:grid-cols-2 gap-10 items-center p-8 sm:p-12">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-emerald-400 mb-3">Preço</p>
                <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white font-vendeei mb-4">
                  Um preço só, sem surpresa
                </h2>
                <p className="text-slate-300 font-medium text-lg leading-relaxed mb-6">
                  Teste o sistema completo por 7 dias, sem cartão. Se fizer
                  sentido para a sua loja, continue por R$ 14,90 por mês, pago
                  no Pix dentro do próprio sistema. Sem fidelidade: não quis
                  continuar, é só não renovar.
                </p>
                <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-slate-300">
                  <li className="inline-flex items-center gap-1.5">
                    <CalendarCheck size={16} className="text-emerald-400" aria-hidden /> 7 dias grátis
                  </li>
                  <li className="inline-flex items-center gap-1.5">
                    <QrCode size={16} className="text-emerald-400" aria-hidden /> Pix, sem boleto
                  </li>
                  <li className="inline-flex items-center gap-1.5">
                    <ShieldCheck size={16} className="text-emerald-400" aria-hidden /> Sem fidelidade
                  </li>
                </ul>
              </div>
              <div className="bg-white rounded-3xl p-7 sm:p-8 shadow-xl">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm text-slate-500 font-bold uppercase tracking-widest">Plano mensal</p>
                  <span className="bg-emerald-50 text-emerald-700 text-xs font-bold px-3 py-1.5 rounded-full">
                    7 dias grátis
                  </span>
                </div>
                <p className="text-5xl font-extrabold text-slate-900 font-vendeei mb-6">
                  R$ 14,90<span className="text-base font-bold text-slate-400">/mês</span>
                </p>
                <ul className="space-y-3 mb-7">
                  {planIncludes.map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <span className="bg-emerald-50 text-emerald-600 rounded-full p-1 mt-0.5 shrink-0">
                        <Check size={14} strokeWidth={3} aria-hidden />
                      </span>
                      <span className="font-semibold text-slate-700">{item}</span>
                    </li>
                  ))}
                </ul>
                <PrimaryCta onClick={onSignUp} className="w-full">
                  Começar o teste grátis
                </PrimaryCta>
                <p className="text-xs text-slate-400 font-medium text-center mt-3.5">
                  Sem cartão para testar. Pagamento no Pix, só se continuar.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="duvidas" className="max-w-3xl mx-auto px-5 sm:px-8 py-16 sm:py-20 scroll-mt-20">
        <div className="lv2-reveal text-center mb-10">
          <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-emerald-600 mb-3">Dúvidas</p>
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 font-vendeei">
            Perguntas frequentes
          </h2>
        </div>
        <div className="space-y-3.5">
          {faqs.map((faq) => (
            <details
              key={faq.question}
              className="lv2-reveal group bg-white rounded-3xl border border-slate-100 shadow-sm open:shadow-md open:border-emerald-100 transition-shadow"
            >
              <summary className="flex items-center justify-between gap-4 px-6 sm:px-7 py-5 cursor-pointer list-none [&::-webkit-details-marker]:hidden rounded-3xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/30">
                <span className="font-extrabold text-slate-800 font-vendeei">{faq.question}</span>
                <span className="bg-emerald-50 text-emerald-600 rounded-full p-1.5 shrink-0 transition-transform group-open:rotate-180">
                  <ChevronDown size={18} aria-hidden />
                </span>
              </summary>
              <p className="px-6 sm:px-7 pb-6 text-slate-500 font-medium leading-relaxed">{faq.answer}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA final */}
      <section className="max-w-6xl mx-auto px-5 sm:px-8 pb-16 sm:pb-20">
        <div className="lv2-reveal relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 px-6 py-14 sm:p-16 text-center shadow-2xl shadow-emerald-500/25">
          <div className="absolute inset-0 lv2-dots opacity-30 [mask-image:radial-gradient(ellipse_60%_80%_at_50%_50%,black,transparent)] pointer-events-none" aria-hidden />
          <div className="relative">
            <h2 className="text-3xl sm:text-[2.6rem] leading-[1.12] font-extrabold tracking-tight text-white font-vendeei mb-4 max-w-2xl mx-auto">
              Pronto para organizar sua loja?
            </h2>
            <p className="text-emerald-50 font-medium text-lg mb-9 max-w-xl mx-auto">
              Crie sua conta e teste o sistema completo por 7 dias grátis.
              Depois, R$ 14,90/mês no Pix — só se fizer sentido para você.
            </p>
            <button
              onClick={onSignUp}
              className="inline-flex items-center justify-center gap-2 px-9 py-4 rounded-2xl font-bold text-lg bg-white text-emerald-700 shadow-xl hover:-translate-y-0.5 hover:shadow-2xl transition-all active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/60"
            >
              Criar minha conta grátis
              <ArrowRight size={20} aria-hidden />
            </button>
            <p className="text-sm font-semibold text-emerald-100 mt-5">
              Sem cartão para testar · Sem instalar nada · Sem fidelidade
            </p>
          </div>
        </div>
      </section>

      {/* Rodapé */}
      <footer className="bg-slate-900">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-12">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-8 pb-9 border-b border-white/10">
            <div className="max-w-sm">
              <Logo dark />
              <p className="text-slate-400 font-medium leading-relaxed mt-4">
                Gestão simples para a pequena loja: PDV, estoque, clientes e
                catálogo online com pedido no WhatsApp.
              </p>
            </div>
            <nav className="flex gap-14" aria-label="Links do rodapé">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-slate-500 mb-3.5">Produto</p>
                <ul className="space-y-2.5 font-semibold text-slate-300">
                  <li><a href="#funcionalidades" className="hover:text-emerald-400 transition-colors">Funcionalidades</a></li>
                  <li><a href="#como-funciona" className="hover:text-emerald-400 transition-colors">Como funciona</a></li>
                  <li><a href="#catalogo" className="hover:text-emerald-400 transition-colors">Catálogo online</a></li>
                  <li><a href="#preco" className="hover:text-emerald-400 transition-colors">Preço</a></li>
                </ul>
              </div>
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-slate-500 mb-3.5">Conta</p>
                <ul className="space-y-2.5 font-semibold text-slate-300">
                  <li>
                    <button onClick={onSignUp} className="hover:text-emerald-400 transition-colors cursor-pointer">
                      Começar grátis
                    </button>
                  </li>
                  <li>
                    <button onClick={onLogin} className="hover:text-emerald-400 transition-colors cursor-pointer">
                      Já sou cliente, entrar
                    </button>
                  </li>
                  <li><a href="#duvidas" className="hover:text-emerald-400 transition-colors">Dúvidas frequentes</a></li>
                </ul>
              </div>
            </nav>
          </div>
          <div className="pt-7 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm font-medium text-slate-500">
            <p>© {new Date().getFullYear()} Vendeei. Todos os direitos reservados.</p>
            <p>Feito para o pequeno lojista brasileiro.</p>
          </div>
        </div>
      </footer>
    </div>
  );
};
