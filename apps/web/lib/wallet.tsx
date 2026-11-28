'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

export const EXPECTED_PASSPHRASE = 'Test SDF Network ; September 2015'

export type WalletStatus = 'detecting' | 'unavailable' | 'disconnected' | 'connected' | 'wrong-network'

type WalletContextValue = {
  status: WalletStatus
  address: string | null
  networkName: string | null
  error: string | null
  connect: () => Promise<void>
  disconnect: () => void
  refresh: () => Promise<void>
  sign: (xdr: string, networkPassphrase: string) => Promise<string>
}

const WalletContext = createContext<WalletContextValue | null>(null)

type Freighter = typeof import('@stellar/freighter-api')

async function loadFreighter(): Promise<Freighter> {
  return import('@stellar/freighter-api')
}

function errorText(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message)
  }
  return 'Freighter did not respond.'
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<WalletStatus>('detecting')
  const [address, setAddress] = useState<string | null>(null)
  const [networkName, setNetworkName] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const busy = useRef(false)

  const detect = useCallback(async (prompt: boolean) => {
    if (busy.current) return
    busy.current = true
    try {
      const freighter = await loadFreighter()
      const connected = await freighter.isConnected()
      if (connected.error) {
        setStatus('unavailable')
        setError(errorText(connected.error))
        return
      }
      if (!connected.isConnected) {
        setStatus('unavailable')
        setError('Freighter is not installed or is unavailable in this browser.')
        return
      }

      const allowed = await freighter.isAllowed()
      if ((!allowed.isAllowed && !prompt) || allowed.error) {
        setStatus('disconnected')
        setAddress(null)
        return
      }

      const access = prompt ? await freighter.requestAccess() : await freighter.getAddress()
      if (access.error || !access.address) {
        setStatus(prompt ? 'disconnected' : 'disconnected')
        setError(access.error ? errorText(access.error) : null)
        return
      }

      const network = await freighter.getNetwork()
      if (network.error) {
        setStatus('disconnected')
        setError(errorText(network.error))
        return
      }

      setAddress(access.address)
      setNetworkName(network.network)
      setError(null)
      setStatus(network.networkPassphrase === EXPECTED_PASSPHRASE ? 'connected' : 'wrong-network')
    } catch (caught) {
      setStatus('unavailable')
      setError(errorText(caught))
    } finally {
      busy.current = false
    }
  }, [])

  useEffect(() => {
    void detect(false)
  }, [detect])

  useEffect(() => {
    function onFocus() {
      if (status === 'connected' || status === 'wrong-network') void detect(false)
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [detect, status])

  const connect = useCallback(async () => {
    setStatus('detecting')
    setError(null)
    await detect(true)
  }, [detect])

  const disconnect = useCallback(() => {
    setAddress(null)
    setNetworkName(null)
    setError(null)
    setStatus('disconnected')
  }, [])

  const refresh = useCallback(async () => {
    await detect(false)
  }, [detect])

  const sign = useCallback(
    async (xdr: string, networkPassphrase: string) => {
      if (!address) throw new Error('Connect Freighter first.')
      if (networkPassphrase !== EXPECTED_PASSPHRASE) {
        throw new Error('This dashboard only signs for Stellar testnet.')
      }
      const freighter = await loadFreighter()
      const network = await freighter.getNetwork()
      if (network.error || network.networkPassphrase !== EXPECTED_PASSPHRASE) {
        throw new Error(
          `Freighter is on ${network.network ?? 'an unknown network'}. Switch it to Testnet before signing.`,
        )
      }
      const signed = await freighter.signTransaction(xdr, {
        networkPassphrase,
        address,
      })
      if (signed.error || !signed.signedTxXdr) {
        throw new Error(signed.error ? errorText(signed.error) : 'Freighter returned no signature.')
      }
      return signed.signedTxXdr
    },
    [address],
  )

  const value = useMemo(
    () => ({ status, address, networkName, error, connect, disconnect, refresh, sign }),
    [status, address, networkName, error, connect, disconnect, refresh, sign],
  )

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
}

export function useWallet(): WalletContextValue {
  const context = useContext(WalletContext)
  if (!context) throw new Error('useWallet must be used inside WalletProvider')
  return context
}
