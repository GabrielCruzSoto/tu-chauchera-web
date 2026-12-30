import { create } from 'zustand'
import type { BudgetPeriodConfig, UserPreferences } from '@/shared/types/settings'
import { useSyncStore } from '@/features/sync/store/syncSlice'

export const DEFAULT_BUDGET_PERIOD: BudgetPeriodConfig = {
  mode: 'CALENDAR_MONTH',
  startDay: 1,
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  currency: 'CLP',
  dateFormat: 'DD/MM/YYYY',
  theme: 'dark',
  budgetPeriod: DEFAULT_BUDGET_PERIOD,
  updatedAt: new Date().toISOString(),
}

export interface SettingsState {
  preferences: UserPreferences
  isLoaded: boolean

  // Actions
  setPreferences: (preferences: UserPreferences) => void
  updatePreferences: (updates: Partial<UserPreferences>) => void
  resetPreferences: () => void
}

export const useSettingsStore = create<SettingsState>(set => ({
  preferences: DEFAULT_USER_PREFERENCES,
  isLoaded: false,

  setPreferences: preferences => {
    set({
      preferences: {
        ...preferences,
        currency: 'CLP',
        budgetPeriod: preferences.budgetPeriod ?? DEFAULT_BUDGET_PERIOD,
      },
      isLoaded: true,
    })
  },

  updatePreferences: updates => {
    set(state => ({
      preferences: {
        ...state.preferences,
        ...updates,
        currency: 'CLP',
        updatedAt: new Date().toISOString(),
      },
      isLoaded: true,
    }))
    useSyncStore.getState().queueSyncDomain('preferences')
  },

  resetPreferences: () => {
    set({
      preferences: {
        ...DEFAULT_USER_PREFERENCES,
        updatedAt: new Date().toISOString(),
      },
      isLoaded: false,
    })
  },
}))
