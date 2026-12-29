import React, { useState, useMemo } from 'react'
import { useObligationsStore } from '@/features/obligations/store/obligationsSlice'
import type { ThirdPartyContact } from '@/shared/types/domain'
import {
  findExactDuplicateContact,
  findSimilarContacts,
  findUnregisteredLegacyNames,
  getContactUsageCount,
} from '@/features/obligations/utils/contactMatching'

export const ContactManagerTab: React.FC = () => {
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

  const handleStartEdit = (contact: ThirdPartyContact) => {
    setEditingId(contact.id)
    setNameInput(contact.name)
    setRelationshipInput(contact.relationship ?? '')
    setNotesInput(contact.notes ?? '')
    setErrorMessage(null)
    setSuccessMessage(null)
  }

  const handleCancelEdit = () => {
    setEditingId(null)
    setNameInput('')
    setRelationshipInput('')
    setNotesInput('')
    setErrorMessage(null)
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
      setSuccessMessage(`Persona "${trimmedName}" actualizada exitosamente.`)
      handleCancelEdit()
    } else {
      const created = addContact({
        name: trimmedName,
        relationship: relationshipInput.trim() || undefined,
        notes: notesInput.trim() || undefined,
      })
      setSuccessMessage(`Persona "${created.name}" registrada exitosamente.`)
      handleCancelEdit()
    }
  }

  const handleDelete = (contact: ThirdPartyContact) => {
    const count = getContactUsageCount(contact, obligations)
    if (count > 0) {
      setErrorMessage(
        `No se puede eliminar a "${contact.name}" porque está en uso por ${count} obligación(es) activa(s).`,
      )
      setSuccessMessage(null)
      return
    }

    deleteContact(contact.id)
    if (editingId === contact.id) {
      handleCancelEdit()
    }
    setSuccessMessage(`Registro "${contact.name}" eliminado exitosamente.`)
    setErrorMessage(null)
  }

  const handleImportLegacy = () => {
    const created = importLegacyContacts()
    setErrorMessage(null)
    setSuccessMessage(
      created.length > 0
        ? `Se importaron y vincularon ${created.length} persona(s) desde obligaciones previas.`
        : 'Se vincularon tus obligaciones previas con los registros existentes.',
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-bold text-white flex items-center gap-2">
          <span>👥</span> Mantenedor de Personas y Acreedores
        </h3>
        <p className="text-xs text-slate-400">
          Centraliza a tus acreedores y contactos para reutilizarlos en tus obligaciones P2P sin
          duplicar cuentas por errores de tipeo.
        </p>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex justify-between items-center"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            aria-label="Cerrar mensaje de error"
            className="text-rose-400 hover:text-rose-200 ml-2 min-h-[36px] min-w-[36px] p-2 flex items-center justify-center rounded-lg hover:bg-rose-500/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 transition cursor-pointer"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex justify-between items-center"
        >
          <span>{successMessage}</span>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            aria-label="Cerrar mensaje de confirmación"
            className="text-emerald-400 hover:text-emerald-200 ml-2 min-h-[36px] min-w-[36px] p-2 flex items-center justify-center rounded-lg hover:bg-emerald-500/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 transition cursor-pointer"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>
      )}

      {legacyNames.length > 0 && (
        <div className="p-4 rounded-2xl bg-sky-500/10 border border-sky-500/30 text-xs text-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="font-semibold">
              Se detectaron {legacyNames.length} persona(s) sin registrar en obligaciones previas
            </div>
            <div className="text-[11px] text-sky-300/80 mt-0.5">{legacyNames.join(', ')}</div>
          </div>
          <button
            type="button"
            onClick={handleImportLegacy}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs cursor-pointer transition shrink-0"
          >
            Importar y vincular ({legacyNames.length})
          </button>
        </div>
      )}

      {/* Contact Create/Edit Card Form */}
      <form
        onSubmit={handleSave}
        className="p-4 sm:p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4"
      >
        <div className="flex justify-between items-center">
          <span className="text-sm font-semibold text-slate-200">
            {editingId ? '✏️ Editar Persona / Acreedor' : '➕ Nueva Persona / Acreedor'}
          </span>
          {editingId && (
            <button
              type="button"
              onClick={handleCancelEdit}
              className="text-xs text-slate-400 hover:text-slate-200 min-h-[32px] px-2 flex items-center cursor-pointer"
            >
              Cancelar edición
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
          <div className="sm:col-span-5">
            <label
              htmlFor="contact-name-input"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Nombre completo / Alias
            </label>
            <input
              id="contact-name-input"
              type="text"
              placeholder="Ej. Jonathan Pérez"
              value={nameInput}
              onChange={e => {
                setNameInput(e.target.value)
                setErrorMessage(null)
              }}
              className="w-full min-h-[44px] px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:border-emerald-500 transition"
            />
          </div>

          <div className="sm:col-span-5">
            <label
              htmlFor="contact-relationship-input"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Relación / Referencia (Opcional)
            </label>
            <input
              id="contact-relationship-input"
              type="text"
              placeholder="Ej. Hermano, Amigo, Colega"
              value={relationshipInput}
              onChange={e => setRelationshipInput(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:border-emerald-500 transition"
            />
          </div>

          <div className="sm:col-span-2 flex justify-end">
            <button
              type="submit"
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-xs sm:text-sm font-semibold text-white cursor-pointer shadow transition"
            >
              {editingId ? 'Guardar' : 'Agregar'}
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="contact-notes-input"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Notas / Datos de transferencia (Opcional)
          </label>
          <input
            id="contact-notes-input"
            type="text"
            placeholder="Ej. Cuenta RUT Banco Estado, paga los días 5"
            value={notesInput}
            onChange={e => setNotesInput(e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:border-emerald-500 transition"
          />
        </div>

        {exactDuplicate && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200"
          >
            Ya existe un registro con el nombre &quot;{exactDuplicate.name}&quot;.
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
                  className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/60 px-2.5 py-1.5 rounded-lg border border-amber-500/20"
                >
                  <span>
                    {sim.name}
                    {sim.relationship ? ` (${sim.relationship})` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleStartEdit(sim)}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 font-semibold text-xs cursor-pointer transition"
                  >
                    Usar &quot;{sim.name}&quot;
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </form>

      {/* Registered Contacts List */}
      <div className="rounded-2xl bg-slate-900/40 border border-slate-800/80 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 bg-slate-900/60 flex justify-between items-center">
          <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
            Personas y Acreedores Registrados ({contactList.length})
          </span>
        </div>

        {contactList.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No hay personas ni acreedores registrados aún.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {contactList.map(contact => {
              const usageCount = getContactUsageCount(contact, obligations)
              return (
                <div
                  key={contact.id}
                  data-testid={`contact-row-${contact.id}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-4 gap-3 hover:bg-slate-800/20 transition"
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
                      <div className="text-xs text-slate-400 truncate mt-0.5">{contact.notes}</div>
                    )}
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {usageCount}{' '}
                      {usageCount === 1 ? 'obligación asociada' : 'obligaciones asociadas'}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => handleStartEdit(contact)}
                      className="min-h-[44px] sm:min-h-[36px] px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer transition border border-slate-700"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(contact)}
                      title={
                        usageCount > 0
                          ? `No se puede eliminar porque está en uso (${usageCount} obligaciones)`
                          : 'Eliminar persona'
                      }
                      className={`min-h-[44px] sm:min-h-[36px] px-3.5 py-2 text-xs font-medium rounded-lg cursor-pointer transition ${
                        usageCount > 0
                          ? 'bg-slate-800/40 text-slate-500 border border-slate-800 cursor-not-allowed'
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
  )
}
