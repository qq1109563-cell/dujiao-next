<script setup lang="ts">
import { onMounted, ref, watchPostEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import ImageCaptcha from '../../../components/captcha/ImageCaptcha.vue'
import type { CaptchaPayload } from '../../../api'

const model = defineModel<CaptchaPayload>({ required: true })
defineProps<{ disabled: boolean }>()
defineEmits<{ 'config-stale': [] }>()
const { t } = useI18n()
const box = ref<HTMLElement>()
const field = ref<HTMLInputElement>()
const image = ref<InstanceType<typeof ImageCaptcha>>()
// The common challenge owns its input and refresh state, but has no input ID prop.
onMounted(() => {
  const input = box.value?.querySelector('input')
  if (!input) return
  input.id = 'ug-access-image'
  input.enterKeyHint = 'done'
  input.autocapitalize = 'off'
  input.spellcheck = false
  field.value = input
})
watchPostEffect(() => {
  if (field.value) field.value.placeholder = t('auth.common.captchaLabel')
})
defineExpose({ refresh: (clearCode = true) => image.value?.refresh(clearCode), clear: () => image.value?.clear() })
</script>

<template>
  <div ref="box" class="ug-access__captcha">
    <label for="ug-access-image">{{ t('unigift.authV3.imageCode') }}</label>
    <ImageCaptcha ref="image" v-model="model" :disabled="disabled" @config-stale="$emit('config-stale')" />
  </div>
</template>
