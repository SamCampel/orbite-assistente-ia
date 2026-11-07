import { redirect } from 'next/navigation'

// Cadastro público desativado: contas são criadas manualmente pelo administrador no Supabase.
export default function RegisterPage() {
  redirect('/login?acesso=restrito')
}
