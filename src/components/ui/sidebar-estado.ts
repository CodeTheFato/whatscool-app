// Cookie que guarda o menu lateral aberto ou recolhido. Fica fora de sidebar.tsx ("use client") para o
// layout do servidor ler o mesmo nome e já desenhar o menu no estado certo, sem piscar na hidratação.
export const SIDEBAR_COOKIE_NAME = "sidebar_state"
