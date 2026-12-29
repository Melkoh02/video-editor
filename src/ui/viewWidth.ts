import { create } from 'zustand'

/** Width of the visible part of the timeline, shared with the zoom control. */
const useView = create(() => ({ width: 0 }))
export const useViewWidth = () => useView((s) => s.width)
export const setViewWidth = (width: number) => useView.setState({ width })
