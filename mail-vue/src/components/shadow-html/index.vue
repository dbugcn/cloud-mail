<template>
  <div class="content-box" ref="contentBox">
    <div ref="container" class="content-html"></div>
  </div>
</template>

<script setup>
import { ref, onMounted, watch } from 'vue'
import { sanitizeEmailHtml } from '@/utils/email-html.js'

const BLOCKED_TAGS = new Set(['SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'BASE', 'FRAME'])

const HOST_CSS = `
:host {
  all: initial;
  width: 100%;
  height: 100%;
  font-family: Inter, 'Helvetica Neue', Helvetica, 'PingFang SC',
    'Hiragino Sans GB', 'Microsoft YaHei', '微软雅黑', Arial, sans-serif;
  font-size: 14px;
  line-height: 1.5;
  color: #13181D;
  word-break: break-word;
}

h1, h2, h3, h4 {
  font-size: 18px;
  font-weight: 700;
}

p {
  margin: 0;
}

a {
  text-decoration: none;
  color: #005CC5;
}

img {
  max-width: 100%;
}

.shadow-content {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  overflow: auto;
  background: transparent;
  color: inherit;
}

table {
  width: 100%;
  border-collapse: collapse;
}

table td {
  padding: 6px 12px;
  border: 1px solid #DDDDDD;
}

blockquote {
  margin: 0;
}

pre {
  white-space: pre-wrap;
}

`

const props = defineProps({
  html: {
    type: String,
    default: ''
  },
  containerStyle: {
    type: [String, Object],
    default: () => ({})
  }
})

const container = ref(null)
const contentBox = ref(null)
let shadowRoot = null
let content = null

function updateContent() {
  if (!shadowRoot || !content) return
  content.innerHTML = sanitizeEmailHtml(props.html || '')
  const doc = new DOMParser().parseFromString(props.html || '', 'text/html')
  content.style.cssText = ''
  content.style.cssText = props.containerStyle || ''
  if (doc.body?.style?.cssText) {
    content.style.cssText = doc.body.style.cssText
  }
  content.style.overflow = 'auto'
}

watch(
  () => props.html,
  () => {
    updateContent()
  }
)

watch(
  () => props.containerStyle,
  () => {
    updateContent()
  }
)

onMounted(() => {
  shadowRoot = container.value.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = HOST_CSS
  shadowRoot.appendChild(style)
  content = document.createElement('div')
  content.className = 'shadow-content'
  shadowRoot.appendChild(content)
  updateContent()
})
</script>

<style scoped>
.content-box {
  height: 100%;
  width: 100%;
  overflow: hidden;
}

.content-html {
  height: 100%;
  width: 100%;
}
</style>
