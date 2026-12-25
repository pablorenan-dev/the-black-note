// React sem etapa de compilação: htm transforma as crases em createElement.
export const { React, ReactDOM } = globalThis;

export const html = globalThis.htm.bind(React.createElement);
export const { memo, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } = React;
