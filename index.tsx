// pages/index.tsx
// Root: redirects rider → /rider, admin → /admin, else → /rider (login)
import { GetServerSideProps } from 'next'
import { verifyToken } from '../lib/auth'

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const token = ctx.req.cookies['fleetops_token']
  if (token) {
    const payload = verifyToken(token)
    if (payload?.role === 'admin') return { redirect: { destination: '/admin', permanent: false } }
    if (payload?.role === 'rider') return { redirect: { destination: '/rider', permanent: false } }
  }
  return { redirect: { destination: '/rider', permanent: false } }
}

export default function Home() { return null }
