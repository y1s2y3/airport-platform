<template>
  <!-- 与 Element Plus 同坐标系 / 线宽：viewBox 1024，圆环线宽 76（≈EP 图标 64~80） -->
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" aria-hidden="true">
    <!-- 回放圆环：顶部留缺口（缺口由箭头收口），线宽与侧栏其它 Element Plus 图标一致 -->
    <circle
      cx="512"
      cy="512"
      r="356"
      fill="none"
      stroke="currentColor"
      stroke-width="76"
      stroke-dasharray="2050 187"
      transform="rotate(-75 512 512)"
    />
    <!-- 缺口处箭头：示意「循环回放」 -->
    <path fill="currentColor" d="M535.8 137 397.1 83.1 442.7 253.1Z" />
    <!-- 中央播放三角 -->
    <path fill="currentColor" d="M450 396v232l198-116Z" />
  </svg>
</template>
