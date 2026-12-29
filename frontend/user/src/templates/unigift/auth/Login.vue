<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { LoaderCircle } from 'lucide-vue-next'
import AuthImageCaptcha from '../components/AuthImageCaptcha.vue'
import TurnstileCaptcha from '../../../components/captcha/TurnstileCaptcha.vue'
import GoogleIdentityButton from '../../../components/auth/GoogleIdentityButton.vue'
import InviteCodeDialog from '../../../components/InviteCodeDialog.vue'
import { useLogin } from '../../../composables/useLogin'
import AuthPassword from '../components/AuthPassword.vue'
import AuthShell from '../components/AuthShell.vue'

const { t } = useI18n()
const {
  userAuthStore, brandSiteName, email, password, rememberMe,
  step, totpMode, totpCode, recoveryCode, challengeRemainingSeconds, handleVerify2FA, cancel2FA,
  error, info, formValidation, loginCaptchaEnabled, captchaProvider, captchaPayload, turnstileToken, turnstileSiteKey,
  imageCaptchaRef, turnstileRef, handleCaptchaConfigStale,
  registrationEnabled, emailVerificationEnabled, inviteOnlyEnabled, registerLink, continueAfterLogin,
  showTelegramWidget, telegramWidgetRef, showTelegramOidc, startTelegramOidc,
  showMiniAppLoginHint, attemptingMiniAppLogin, showTelegramMiniAppEntry, openTelegramMiniAppEntry,
  googleClientID, googleButtonLocale, googleIdentityUXMode, googleRedirectLoginURI,
  prepareGoogleRedirectLogin, showGoogleLogin, showThirdPartyLogin,
  handleGoogleCredential, handleGoogleScriptError, handleLogin,
} = useLogin()
void imageCaptchaRef
void turnstileRef
void telegramWidgetRef
const verification = ref<HTMLInputElement>()
const emailField = ref<HTMLInputElement>()
const formError = ref<HTMLElement>()
const loginForm = ref<HTMLFormElement>()
// A redirected sign-in can mount directly on the two-factor step.
watch(verification, field => field?.focus(), { flush: 'post' })
watch(step, (_, previous) => {
  if (previous === 'totp') emailField.value?.focus()
}, { flush: 'post' })
watch(error, message => {
  if (!message) return
  void nextTick(() => {
    if (step.value === 'totp') verification.value?.focus()
    else formError.value?.focus()
  })
}, { flush: 'post' })
watch(email, value => { if (formValidation.hasError('email')) formValidation.validateField('email', value) })
watch(password, value => { if (formValidation.hasError('password')) formValidation.validateField('password', value) })
async function submitLogin() {
  await handleLogin()
  await nextTick()
  if (!error.value) loginForm.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
}
</script>

<template>
  <AuthShell :brand="brandSiteName"
    :title="step === 'totp' ? t('auth.login.totp.title') : t('unigift.authV3.signIn')"
    :subtitle="step !== 'totp' ? t('unigift.authV3.loginIntro') : totpMode === 'code' ? t('auth.login.totp.subtitle') : t('unigift.authV3.recoveryIntro')">
    <form v-if="step === 'totp'" class="ug-access__form" :aria-busy="userAuthStore.loading" @submit.prevent="handleVerify2FA">
      <div class="ug-access__field">
        <label for="ug-access-verify">{{ t(totpMode === 'code' ? 'auth.login.totp.codeLabel' : 'auth.login.totp.recoveryLabel') }}</label>
        <input v-if="totpMode === 'code'" id="ug-access-verify" ref="verification" v-model="totpCode" required
          type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code"
          :aria-invalid="!!error" :aria-describedby="error ? 'ug-access-verify-error' : undefined"
          :placeholder="t('auth.login.totp.codePlaceholder')" />
        <input v-else id="ug-access-verify" ref="verification" v-model="recoveryCode" required
          type="text" autocapitalize="off" autocorrect="off" :spellcheck="false" autocomplete="off"
          :aria-invalid="!!error" :aria-describedby="error ? 'ug-access-verify-error' : undefined"
          :placeholder="t('auth.login.totp.recoveryPlaceholder')" />
        <p class="ug-access__hint" role="timer">{{ t('auth.login.totp.countdown', { seconds: challengeRemainingSeconds }) }}</p>
      </div>
      <p v-if="error" id="ug-access-verify-error" role="alert" class="ug-access__error">{{ error }}</p>
      <button type="submit" class="ug-button" :disabled="userAuthStore.loading">
        {{ t(userAuthStore.loading ? 'auth.login.totp.verifying' : 'auth.login.totp.submit') }}
      </button>
      <div class="ug-access__split">
        <button type="button" class="ug-link" :disabled="userAuthStore.loading" @click="totpMode = totpMode === 'code' ? 'recovery' : 'code'">
          {{ t(totpMode === 'code' ? 'auth.login.totp.useRecovery' : 'auth.login.totp.useCode') }}
        </button>
        <button type="button" :disabled="userAuthStore.loading" @click="cancel2FA">{{ t('auth.login.totp.cancel') }}</button>
      </div>
    </form>
    <form v-else ref="loginForm" class="ug-access__form" :aria-busy="userAuthStore.loading" @submit.prevent="submitLogin">
      <div class="ug-access__field">
        <label for="ug-access-email">{{ t('auth.login.emailLabel') }}</label>
        <input id="ug-access-email" ref="emailField" v-model.trim="email" name="email" type="email" required autocomplete="email" inputmode="email" enterkeyhint="next"
          autocapitalize="off" autocorrect="off" :spellcheck="false" :placeholder="t('auth.login.emailPlaceholder')"
          :aria-invalid="formValidation.hasError('email')" :aria-describedby="formValidation.hasError('email') ? 'ug-access-email-error' : undefined"
          @blur="formValidation.touchField('email', email)" />
        <p v-if="formValidation.hasError('email')" id="ug-access-email-error" class="ug-access__error" role="alert">{{ formValidation.getError('email') }}</p>
      </div>
      <AuthPassword v-model="password" :busy="userAuthStore.loading" :label="t('auth.login.passwordLabel')"
        :placeholder="t('auth.login.passwordPlaceholder')" :error="formValidation.getError('password')"
        @blur="formValidation.touchField('password', password)" />
      <AuthImageCaptcha v-if="loginCaptchaEnabled && captchaProvider === 'image'" ref="imageCaptchaRef"
        v-model="captchaPayload" :disabled="userAuthStore.loading" @config-stale="handleCaptchaConfigStale" />
      <div v-else-if="loginCaptchaEnabled && captchaProvider === 'turnstile'" class="ug-access__challenge">
        <TurnstileCaptcha ref="turnstileRef" v-model="turnstileToken" :site-key="turnstileSiteKey" />
      </div>
      <div class="ug-access__split">
        <label class="ug-access__check"><input type="checkbox" v-model="rememberMe" />{{ t('auth.login.rememberMe') }}</label>
        <RouterLink v-if="emailVerificationEnabled" class="ug-link" to="/auth/forgot">{{ t('auth.login.forgot') }}</RouterLink>
      </div>
      <p v-if="info" class="ug-access__info" role="status">{{ info }}</p>
      <p v-if="error" ref="formError" class="ug-access__error" role="alert" tabindex="-1">{{ error }}</p>
      <button type="submit" class="ug-button" :disabled="userAuthStore.loading">
        <LoaderCircle v-if="userAuthStore.loading" class="ug-access__spinner" :size="17" aria-hidden="true" />
        {{ t(userAuthStore.loading ? 'auth.login.submitting' : 'auth.login.submit') }}
      </button>
      <div v-if="showThirdPartyLogin" class="ug-access__social">
        <p class="ug-access__divider">{{ t('auth.login.socialOr') }}</p>
        <template v-if="showTelegramWidget">
          <div ref="telegramWidgetRef" class="ug-access__widget"></div>
          <p>{{ t('auth.login.telegramHint') }}</p>
        </template>
        <template v-else-if="showTelegramOidc">
          <button type="button" class="ug-button ug-button--quiet" :disabled="userAuthStore.loading" @click="startTelegramOidc">
            {{ t('auth.login.telegramOidcButton') }}
          </button>
          <p>{{ t('auth.login.telegramOidcHint') }}</p>
        </template>
        <p v-else-if="showMiniAppLoginHint">{{ t(attemptingMiniAppLogin ? 'auth.login.telegramMiniAppLoggingIn' : 'auth.login.telegramMiniAppHint') }}</p>
        <template v-if="showGoogleLogin">
          <GoogleIdentityButton :client-id="googleClientID" :locale="googleButtonLocale" :ux-mode="googleIdentityUXMode"
            :login-uri="googleRedirectLoginURI" :prepare-redirect="prepareGoogleRedirectLogin" :disabled="userAuthStore.loading"
            :loading-label="t('auth.login.googleLoading')" @credential="handleGoogleCredential" @error="handleGoogleScriptError" />
          <p>{{ t('auth.login.googleHint') }}</p>
        </template>
      </div>
      <div v-if="showTelegramMiniAppEntry" class="ug-access__social">
        <p>{{ t('auth.login.telegramMiniAppEntryHint') }}</p>
        <button type="button" class="ug-button ug-button--quiet" @click="openTelegramMiniAppEntry">{{ t('auth.login.telegramMiniAppEntryAction') }}</button>
      </div>
    </form>
    <template v-if="registrationEnabled && step !== 'totp'" #links>
      <RouterLink class="ug-link" :to="registerLink">{{ t('auth.login.noAccount') }}</RouterLink>
      <p v-if="inviteOnlyEnabled">{{ t('auth.login.inviteOnlyHint') }}</p>
    </template>
    <InviteCodeDialog @success="continueAfterLogin" />
  </AuthShell>
</template>
