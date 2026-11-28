'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Chip, CopyButton, Mono } from './ui'
import { useWallet } from '@/lib/wallet'
import { shortAddress } from '@torch/sdk'

const NAV = [
  { href: '/', label: 'Overview' },
  { href: '/policies', label: 'Policies' },
  { href: '/register', label: 'Register' },
]

function Flame() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="text-ember">
      <path
        fill="currentColor"
        d="M12 2c1.6 4.2-.6 5.6-1.7 7.2-1 1.4-1.2 3.1.2 4.3.3-1.6 1.3-2.7 2.6-3.5-.2 1.7.5 2.6 1.4 3.4 1 .9 1.5 1.9 1.5 3.1A5.9 5.9 0 0 1 12 22a6 6 0 0 1-6-5.9c0-4 3.9-5.6 4.3-9.4.1-1.7 1.1-3.4 1.7-4.7Z"
      />
    </svg>
  )
}

function WalletBar() {
  const wallet = useWallet()

  if (wallet.status === 'detecting') {
    return <span className="text-xs text-muted">Checking Freighter…</span>
  }

  if (!wallet.address) {
    return (
      <div className="flex items-center gap-2">
        {wallet.status === 'unavailable' ? (
          <span className="hidden text-xs text-muted sm:inline" title={wallet.error ?? undefined}>
            Freighter unavailable · reads still work
          </span>
        ) : null}
        <button
          type="button"
          onClick={() => void wallet.connect()}
          className="rounded border border-ember/50 bg-ember-soft px-3 py-1.5 text-xs font-medium text-ember hover:border-ember"
        >
          Connect wallet
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Chip tone={wallet.status === 'wrong-network' ? 'bad' : 'ok'} dot>
        {wallet.networkName ?? 'unknown network'}
      </Chip>
      <span className="hidden items-center gap-1.5 sm:inline-flex">
        <Mono title={wallet.address}>{shortAddress(wallet.address)}</Mono>
        <CopyButton value={wallet.address} label="Copy" />
      </span>
      <button
        type="button"
        onClick={wallet.disconnect}
        className="rounded border border-line px-2 py-1 text-xs text-muted hover:border-muted hover:text-text"
      >
        Disconnect
      </button>
    </div>
  )
}

export function TopBar() {
  const pathname = usePathname()
  const wallet = useWallet()

  return (
    <header className="border-b border-line bg-page/95">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2">
          <Flame />
          <span className="text-sm font-semibold tracking-[0.18em] uppercase">Torch</span>
        </Link>
        <Chip tone="ember">Testnet</Chip>
        <nav aria-label="Primary" className="order-3 flex w-full gap-1 sm:order-none sm:w-auto">
          {NAV.map((item) => {
            const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`rounded px-2.5 py-1.5 text-sm ${
                  active ? 'bg-surface-2 text-text' : 'text-muted hover:text-text'
                }`}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>
        <div className="ml-auto">
          <WalletBar />
        </div>
      </div>
      {wallet.status === 'wrong-network' ? (
        <div className="border-t border-bad/30 bg-bad/10">
          <div className="mx-auto max-w-[1200px] px-4 py-2 text-xs text-bad sm:px-6">
            Freighter is on {wallet.networkName ?? 'another network'}. Reads stay visible. Switch
            Freighter to <strong>Testnet</strong> to register or manage policies.
          </div>
        </div>
      ) : null}
    </header>
  )
}

export function Footer() {
  return (
    <footer className="mt-12 border-t border-line">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-6 text-xs text-muted sm:px-6">
        <span>Testnet · unaudited · no payments</span>
        <span aria-hidden="true">·</span>
        <a
          className="hover:text-ember"
          href="https://github.com/T-O-R-C-H/Torch-contract"
          target="_blank"
          rel="noreferrer"
        >
          Contract repo
        </a>
        <a
          className="hover:text-ember"
          href="https://t-o-r-c-h.github.io/Torch-contract/"
          target="_blank"
          rel="noreferrer"
        >
          Docs
        </a>
        <a
          className="hover:text-ember"
          href={`https://stellar.expert/explorer/testnet/contract/${process.env.NEXT_PUBLIC_REGISTRY_CONTRACT_ID ?? 'CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P'}`}
          target="_blank"
          rel="noreferrer"
        >
          Explorer
        </a>
        <span className="ml-auto">Times are approximate at ~5 seconds per ledger.</span>
      </div>
    </footer>
  )
}
