<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Eye, EyeOff } from 'lucide-vue-next'

const value = defineModel<string>({ required: true })
const props = defineProps<{
  label: string
  placeholder: string
  creating?: boolean
  busy: boolean
  error?: string
  strength?: 'weak' | 'medium' | 'strong'
}>()
const emit = defineEmits<{ blur: [] }>()
const { t } = useI18n()
const visible = ref(false)
function hide() { visible.value = false }
function hideInBackground() { if (document.hidden) hide() }
watch([value, () => props.busy], ([current, busy]) => { if (!current || busy) hide() })
onMounted(() => {
  window.addEventListener('pagehide', hide)
  document.addEventListener('visibilitychange', hideInBackground)
})
onBeforeUnmount(() => {
  window.removeEventListener('pagehide', hide)
  document.removeEventListener('visibilitychange', hideInBackground)
})
</script>

<template>
  <div class="ug-access__field">
    <label for="ug-access-secret">{{ label }}</label>
    <div class="ug-access__secret">
      <input id="ug-access-secret" v-model="value" name="password" :type="visible ? 'text' : 'password'" required enterkeyhint="done"
        :placeholder="placeholder" :autocomplete="creating ? 'new-password' : 'current-password'" autocapitalize="off" autocorrect="off"
        :spellcheck="false" :aria-invalid="!!error" :aria-describedby="error ? 'ug-access-secret-error' : undefined"
        :readonly="busy" @blur="emit('blur')" />
      <button type="button" aria-controls="ug-access-secret" :aria-pressed="visible" :disabled="busy" @click="visible = !visible"
        :aria-label="t(visible ? 'auth.common.hidePassword' : 'auth.common.showPassword')">
        <component :is="visible ? EyeOff : Eye" :size="18" aria-hidden="true" />
      </button>
    </div>
    <p v-if="error" id="ug-access-secret-error" class="ug-access__error" role="alert">{{ error }}</p>
    <div v-else-if="value && strength" class="ug-access__strength" :data-level="strength">
      <span aria-hidden="true"><i /><i /><i /></span>
      {{ t('unigift.authV3.strength') }} · {{ t('formValidation.passwordStrength.' + strength) }}
    </div>
  </div>
</template>
