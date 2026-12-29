<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const code = defineModel<string>({ required: true })
const props = defineProps<{ countdown: number; busy: boolean; placeholder: string }>()
defineEmits<{ send: [] }>()
const { t } = useI18n()
const field = ref<HTMLInputElement>()
const sendButton = ref<HTMLButtonElement>()
watch(() => props.countdown, (seconds, last) => {
  if (seconds > 0 && !last && (document.activeElement === sendButton.value || document.activeElement === document.body)) {
    field.value?.focus()
  }
}, { flush: 'post' })
</script>

<template>
  <div class="ug-access__field">
    <label for="ug-access-code">{{ t('unigift.authV3.emailCode') }}</label>
    <div class="ug-access__code">
      <input id="ug-access-code" ref="field" v-model.trim="code" name="code" type="text" inputmode="numeric" enterkeyhint="next"
        required :placeholder="placeholder" autocomplete="one-time-code"
        autocapitalize="off" autocorrect="off" :spellcheck="false" />
      <button ref="sendButton" type="button" class="ug-button ug-button--quiet" :disabled="busy || countdown > 0" @click="$emit('send')">
        {{ countdown > 0 ? t('auth.common.countdown', { seconds: countdown }) : t('auth.common.sendCode') }}
      </button>
    </div>
    <p v-if="countdown > 0" class="ug-access__hint" role="status">{{ t('unigift.authV3.codeRequested') }}</p>
  </div>
</template>
