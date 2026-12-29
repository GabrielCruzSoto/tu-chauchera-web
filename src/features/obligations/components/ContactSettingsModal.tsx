import React, { useState, useMemo, useEffect } from 'react'
import { useObligationsStore } from '../store/obligationsSlice'
import type { ThirdPartyContact } from '@/shared/types/domain'
import {
  findExactDuplicateContact,
  findSimilarContacts,
  findUnregisteredLegacyNames,
  getContactUsageCount,
} from '../utils/contactMatching'

export interface ContactSettingsModalProps {
  onClose: () => void
  onContactSelected?: (contact: ThirdPartyContact) => void
}

export const ContactSettingsModal: React.FC<ContactSettingsModalProps> = ({
  onClose,
  onContactSelected,
}) => {
  const {
    contacts,
    obligations,
    addContact,
    updateContact,
    deleteContact,
    importLegacyContacts,
  } = useObligationsStore()

  const [editingId, setEditingId] = useState<string | null>(null)
  const [nameInput, setNameInput] = useState('')
  const [relationshipInput, setRelationshipInput] = useState('')
  const [notesInput, setNotesInput] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const contactList = useMemo(
    () =>
      Object.values(contacts).sort((a, b) =>
        a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }),
      ),
    [contacts],
  )

  const legacyNames = useMemo(
    () => findUnregisteredLegacyNames(obligations, contacts),
    [obligations, contacts],
  )

  const exactDuplicate = useMemo(
    () => findExactDuplicateContact(contactList, nameInput, editingId ?? undefined),
    [contactList, nameInput, editingId],
  )

  const similarContacts = useMemo(
    () =>
      exactDuplicate
        ? []
        : findSimilarContacts(contactList, nameInput, editingId ?? undefined),
    [contactList, nameInput, editingId, exactDuplicate],
  )

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [onClose])

  const resetForm = () => {
    setEditingId(null)
    setNameInput('')
    setRelationshipInput('')
    setNotesInput('')
    setErrorMessage(null)
  }

  const handleStartEdit = (contact: ThirdPartyContact) => {
    setEditingId(contact.id)
    setNameInput(contact.name)
    setRelationshipInput(contact.relationship ?? '')
    setNotesInput(contact.notes ?? '')
    setErrorMessage(null)
    setSuccessMessage(null)
  }

  const handleUseExisting = (contact: ThirdPartyContact) => {
    if (onContactSelected) {
      onContactSelected(contact)
    } else {
      handleStartEdit(contact)
    }
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmedName = nameInput.trim()

    if (!trimmedName) {
      setErrorMessage('El nombre de la persona o acreedor no puede estar vacío.')
      return
    }

    if (exactDuplicate) {
      setErrorMessage(`Ya existe un registro con el nombre "${exactDuplicate.name}".`)
      return
    }

    if (editingId) {
      updateContact(editingId, {
        name: trimmedName,
        relationship: relationshipInput.trim() || undefined,
        notes: notesInput.trim() || undefined,
      })
      setSuccessMessage(`Registro "${trimmedName}" actualizado correctamente.`)
      resetForm()
    } else {
      const created = addContact({
        name: trimmedName,
        relationship: relationshipInput.trim() || undefined,
        notes: notesInput.trim() || undefined,
      })
      if (onContactSelected) {
        onContactSelected(created)
        return
      }
      setSuccessMessage(`Registro "${created.name}" agregado correctamente.`)
      resetForm()
    }
  }

  const handleDelete = (contact: ThirdPartyContact) => {
    const count = getContactUsageCount(contact, obligations)
    if (count > 0) {
      setErrorMessage(
        `No se puede eliminar "${contact.name}" porque está en uso por ${count} obligación(es) activa(s).`,
      )
      setSuccessMessage(null)
      return
    }

    deleteContact(contact.id)
    if (editingId === contact.id) {
      resetForm()
    }
    setErrorMessage(null)
    setSuccessMessage(`Registro "${contact.name}" eliminado.`)
  }

  const handleImportLegacy = () => {
    const created = importLegacyContacts()
    setErrorMessage(null)
    setSuccessMessage(
      created.length > 0
        ? `Se importaron y vincularon ${created.length} persona(s) desde tus registros previos.`
        : 'Se vincularon tus obligaciones previas con los registros existentes.',
    )
  }

  const inputClass =
    'w-full min-h-[44px] px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 transition'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="contact-settings-modal-title"
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/80 backdrop-blur-md"
    >
      <div className="w-full sm:max-w-xl max-h-[90vh] sm:max-h-[85vh] rounded-t-2xl sm:rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex justify-between items-center px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-800 flex-shrink-0">
          <div>
            <h2
              id="contact-settings-modal-title"
              className="text-lg sm:text-xl font-bold text-white"
            >
              Registro de Personas y Acreedores
            </h2>
            <p className="text-xs text-slate-400">
              Registra a cada persona una sola vez para evitar cuentas duplicadas por errores de
              escritura.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="min-h-[44px] min-w-[44px] text-slate-400 hover:text-white flex items-center justify-center rounded-xl hover:bg-slate-800 cursor-pointer text-lg font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 transition"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto px-5 py-4 sm:px-6 sm:py-5 space-y-4 flex-1">
          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex justify-between items-center gap-2"
            >
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                aria-label="Cerrar mensaje de error"
                className="text-rose-400 hover:text-rose-200 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-rose-500/10 cursor-pointer"
              >
                <span aria-hidden="true">✕</span>
              </button>
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex justify-between items-center gap-2"
            >
              <span>{successMessage}</span>
              <button
                type="button"
                onClick={() => setSuccessMessage(null)}
                aria-label="Cerrar mensaje de confirmación"
                className="text-emerald-400 hover:text-emerald-200 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-emerald-500/10 cursor-pointer"
              >
                <span aria-hidden="true">✕</span>
              </button>
            </div>
          )}

          {legacyNames.length > 0 && (
            <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-xs text-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="font-semibold">
                  Se encontraron {legacyNames.length} nombre(s) sin registrar en obligaciones
                  previas
                </div>
                <div className="text-[11px] text-sky-300/80 mt-0.5">{legacyNames.join(', ')}</div>
              </div>
              <button
                type="button"
                onClick={handleImportLegacy}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs cursor-pointer transition shrink-0"
              >
                Importar y vincular ({legacyNames.length})
              </button>
            </div>
          )}

          {/* Create / Edit Form */}
          <form
            onSubmit={handleSave}
            className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3"
          >
            <div className="flex justify-between items-center">
              <span className="text-xs font-semibold text-slate-300">
                {editingId ? 'Editar Persona / Acreedor' : 'Nueva Persona / Acreedor'}
              </span>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-slate-400 hover:text-slate-200 min-h-[32px] px-2 flex items-center rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  Cancelar edición
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="contact-modal-name"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Nombre completo / Alias
                </label>
                <input
                  id="contact-modal-name"
                  type="text"
                  placeholder="Ej. Jonathan Pérez"
                  value={nameInput}
                  onChange={e => {
                    setNameInput(e.target.value)
                    setErrorMessage(null)
                  }}
                  className={inputClass}
                />
              </div>
              <div>
                <label
                  htmlFor="contact-modal-relationship"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Relación / Referencia (Opcional)
                </label>
                <input
                  id="contact-modal-relationship"
                  type="text"
                  placeholder="Ej. Hermano, Amigo, Colega"
                  value={relationshipInput}
                  onChange={e => setRelationshipInput(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            {/* Live Duplicate & Similarity Feedback */}
            {exactDuplicate && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <span>
                  Ya existe un registro con el nombre &quot;{exactDuplicate.name}&quot;.
                </span>
                {onContactSelected && (
                  <button
                    type="button"
                    onClick={() => handleUseExisting(exactDuplicate)}
                    className="min-h-[34px] px-3 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 border border-rose-500/40 font-semibold text-xs cursor-pointer transition shrink-0"
                  >
                    Usar &quot;{exactDuplicate.name}&quot;
                  </button>
                )}
              </div>
            )}

            {similarContacts.length > 0 && (
              <div
                role="status"
                className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-2"
              >
                <div className="font-semibold">
                  Posible duplicado detectado: ya existe un nombre muy similar
                </div>
                <div className="space-y-1.5">
                  {similarContacts.map(sim => (
                    <div
                      key={sim.id}
                      className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/60 px-2.5 py-1.5 rounded-lg border border-amber-500/20"
                    >
                      <span className="text-slate-100 font-medium">
                        {sim.name}
                        {sim.relationship ? ` (${sim.relationship})` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleUseExisting(sim)}
                        className="min-h-[32px] px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 font-semibold text-xs cursor-pointer transition"
                      >
                        Usar &quot;{sim.name}&quot;
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="contact-modal-notes"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Notas / Datos de transferencia (Opcional)
              </label>
              <input
                id="contact-modal-notes"
                type="text"
                placeholder="Ej. Cuenta RUT Banco Estado, paga los días 5"
                value={notesInput}
                onChange={e => setNotesInput(e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs sm:text-sm font-semibold text-white cursor-pointer shadow transition"
              >
                {editingId ? 'Guardar Cambios' : '+ Registrar Persona'}
              </button>
            </div>
          </form>

          {/* Registered Contacts List */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-1">
              Personas registradas ({contactList.length})
            </div>

            {contactList.length === 0 ? (
              <div className="p-6 rounded-xl bg-slate-950/40 border border-slate-800/70 text-center text-xs text-slate-400">
                Aún no has registrado personas ni acreedores. Agrega uno arriba para seleccionarlo
                sin errores.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/50 rounded-xl border border-slate-800/70 bg-slate-950/30 overflow-hidden">
                {contactList.map(contact => {
                  const usageCount = getContactUsageCount(contact, obligations)
                  return (
                    <div
                      key={contact.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 hover:bg-slate-800/30 transition"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-white">{contact.name}</span>
                          {contact.relationship && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              {contact.relationship}
                            </span>
                          )}
                        </div>
                        {contact.notes && (
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {contact.notes}
                          </div>
                        )}
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {usageCount}{' '}
                          {usageCount === 1 ? 'obligación activa' : 'obligaciones activas'}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {onContactSelected && (
                          <button
                            type="button"
                            onClick={() => onContactSelected(contact)}
                            className="min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 cursor-pointer transition"
                          >
                            Seleccionar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleStartEdit(contact)}
                          className="min-h-[36px] px-3 py-1.5 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer transition"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(contact)}
                          className={`min-h-[36px] px-3 py-1.5 text-xs rounded-lg cursor-pointer transition ${
                            usageCount > 0
                              ? 'bg-slate-800/50 text-slate-500 cursor-not-allowed'
                              : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/20'
                          }`}
                        >
                          Eliminar
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end px-5 py-4 sm:px-6 sm:py-4 border-t border-slate-800 bg-slate-900/90 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm text-slate-300 cursor-pointer transition"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}
