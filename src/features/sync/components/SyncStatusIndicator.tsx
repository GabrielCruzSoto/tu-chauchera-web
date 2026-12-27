import React, { useEffect } from 'react'
import { useSyncStore } from '../store/syncSlice'
import { isDriveStorageQuotaError } from '@/shared/services/driveErrors'

export const SyncStatusIndicator: React.FC = () => {
  const {
    status,
    errorMessage,
    pendingMutations,
    lastSyncedAt,
    isQuotaExceeded,
    setQuotaExceeded,
    setOnlineStatus,
    forceResync,
  } = useSyncStore()

  useEffect(() => {
    const handleOnline = () => setOnlineStatus(true)
    const handleOffline = () => setOnlineStatus(false)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [setOnlineStatus])

  const syncedLabel = lastSyncedAt
    ? `Última sincronización con Google Drive: ${new Date(lastSyncedAt).toLocaleString()}`
    : 'Sincronizado con Google Drive'

  return (
    <div className="flex items-center gap-2 text-xs">
      {status === 'SYNCED' && (
        <div
          role="status"
          aria-label={syncedLabel}
          title={syncedLabel}
          className="flex items-center justify-center sm:gap-2 text-emerald-400 bg-emerald-500/10 px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-xl border border-emerald-500/20 select-none cursor-default min-h-[32px]"
        >
          <span
            aria-hidden="true"
            className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0"
          />
          <span className="sr-only sm:hidden">{syncedLabel}</span>
          <div className="hidden sm:flex flex-col text-left leading-none">
            <span className="font-semibold text-[11px]">Drive Sincronizado</span>
            {lastSyncedAt && (
              <span className="text-[10px] text-emerald-300/90 font-mono mt-0.5">
                {new Date(lastSyncedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
          </div>
        </div>
      )}

      {status === 'SYNCING' && (
        <div className="flex items-center gap-1.5 text-sky-400 bg-sky-500/10 px-2.5 py-1 rounded-full border border-sky-500/20">
          <svg className="w-3.5 h-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
          <span className="font-medium">Subiendo datos...</span>
        </div>
      )}

      {status === 'PENDING' && (
        <div className="flex items-center gap-2 text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
          <span className="font-medium">{pendingMutations} cambio(s) pendiente(s)</span>
          <button
            onClick={() => void forceResync()}
            className="min-h-[44px] sm:min-h-0 text-amber-300 hover:text-white underline cursor-pointer text-xs sm:text-[10px] flex items-center px-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            Subir ahora
          </button>
        </div>
      )}

      {status === 'ERROR' && (
        <div className="flex items-center gap-2 text-rose-400 bg-rose-500/10 px-2.5 py-1 rounded-full border border-rose-500/20">
          <span
            className={`w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0 ${
              isQuotaExceeded || isDriveStorageQuotaError(errorMessage) ? 'animate-pulse' : ''
            }`}
          />
          {isQuotaExceeded || isDriveStorageQuotaError(errorMessage) ? (
            <button
              type="button"
              onClick={() => setQuotaExceeded(true)}
              className="font-medium hover:underline cursor-pointer flex items-center gap-1 focus:outline-none focus-visible:ring-1 focus-visible:ring-rose-400 text-rose-300 hover:text-white"
              title="Almacenamiento lleno en Google Drive. Haz clic para ver opciones."
            >
              Sin espacio en Drive
            </button>
          ) : (
            <span className="font-medium" title={errorMessage ?? 'Error de sincronización'}>
              Error al sincronizar
            </span>
          )}
          <button
            type="button"
            onClick={() => void forceResync()}
            className="min-h-[44px] sm:min-h-0 text-rose-300 hover:text-white underline cursor-pointer text-xs sm:text-[10px] flex items-center px-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
          >
            Reintentar
          </button>
        </div>
      )}

      {status === 'OFFLINE' && (
        <div className="flex items-center gap-1.5 text-slate-400 bg-slate-800 px-2.5 py-1 rounded-full border border-slate-700">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
          <span className="font-medium">Sin conexión</span>
        </div>
      )}
    </div>
  )
}
