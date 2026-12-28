<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Eye, EyeOff } from 'lucide-vue-next'

const email = defineModel<string>('email', { required: true })
const secret = defineModel<string>('secret', { required: true })
const props = defineProps<{ creating?: boolean; disabled?: boolean; invalidEmail?: boolean; lookup?: boolean }>()
const { t } = useI18n()
const show = ref(false)
const emailInput = ref<HTMLInputElement>()
const emailEdited = ref(false)
const keyEdited = ref(false)
const nonBlank = '.*\\S.*'
const emailError = computed(() => {
  if (!emailEdited.value) return ''
  if (!email.value) return props.lookup ? t('unigift.lookupExtra.needEmail') : ''
  return props.invalidEmail || (props.lookup && emailInput.value?.validity.typeMismatch) ? t('error.email_invalid') : ''
})
const keyError = computed(() => props.lookup && keyEdited.value && !secret.value.trim())

function hideSecret() { show.value = false }
function handleVisibility() { if (document.hidden) hideSecret() }
onMounted(() => {
  document.addEventListener('visibilitychange', handleVisibility)
  window.addEventListener('pagehide', hideSecret)
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', handleVisibility)
  window.removeEventListener('pagehide', hideSecret)
})

watch([secret, () => props.disabled], ([value, disabled]) => {
  if (!value || disabled) show.value = false
})
watch([email, secret], ([address, value]) => {
  if (!address && !value) emailEdited.value = keyEdited.value = false
})
</script>

<template>
  <div class="uo-fieldset">
    <div class="uo-field">
      <label for="ug-order-email">{{ creating ? t('unigift.orders.contact') : t('guestOrders.emailPlaceholder') }}</label>
      <input id="ug-order-email" ref="emailInput" v-model.trim="email" type="email" inputmode="email" autocomplete="email"
        autocapitalize="off" autocorrect="off" :spellcheck="false" required :disabled="disabled"
        @blur="emailEdited = !!email" @invalid="emailEdited = true" :aria-invalid="!!emailError"
        :aria-describedby="emailError || creating ? 'ug-order-email-help' : undefined" />
      <span v-if="emailError" id="ug-order-email-help" class="uo-error" role="alert">{{ emailError }}</span>
      <span v-else-if="creating" id="ug-order-email-help" class="uo-note">{{ t('unigift.orders.emailHelp') }}</span>
    </div>
    <div class="uo-field">
      <label for="ug-order-key">{{ t('guestOrders.passwordPlaceholder') }}</label>
      <div class="uo-reveal">
        <input id="ug-order-key" v-model="secret" :type="show ? 'text' : 'password'"
          :autocomplete="props.creating ? 'new-password' : 'current-password'" autocapitalize="off" :spellcheck="false"
          :placeholder="creating ? t('unigift.orders.passwordHint') : ''" :disabled="disabled" required
          :pattern="lookup ? nonBlank : undefined" autocorrect="off" :aria-invalid="keyError"
          :aria-describedby="keyError ? 'ug-order-key-error' : undefined" @invalid="keyEdited = true" />
        <button type="button" class="uo-icon-button" :disabled="disabled" @click="show = !show"
          aria-controls="ug-order-key" :aria-label="show ? t('unigift.lookupExtra.hideKey') : t('unigift.lookupExtra.showKey')">
          <component :is="show ? EyeOff : Eye" :size="18" aria-hidden="true" />
        </button>
      </div>
      <span v-if="keyError" id="ug-order-key-error" class="uo-error" role="alert">{{ t('unigift.lookupExtra.needKey') }}</span>
    </div>
    <slot />
  </div>
</template>
