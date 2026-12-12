import React from 'react';
import {it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,act,cleanup} from '@testing-library/react';
import LoginWelcomePanel from './LoginWelcomePanel';
vi.mock('framer-motion',()=>({useReducedMotion:()=>false,AnimatePresence:({children}:{children:React.ReactNode})=><>{children}</>,motion:{span:({children,className}:{children:React.ReactNode;className?:string})=><span className={className}>{children}</span>}}));
afterEach(()=>{cleanup();vi.useRealTimers();});
it('rotates the login message and lets the user pause and resume',()=>{vi.useFakeTimers();Object.defineProperty(document,'hidden',{configurable:true,value:false});render(<LoginWelcomePanel/>);expect(screen.getByText('Less busywork.')).toBeInTheDocument();act(()=>vi.advanceTimersByTime(5000));expect(screen.getByText('Less admin.')).toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Pause headline animation'}));act(()=>vi.advanceTimersByTime(10000));expect(screen.getByText('Less admin.')).toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Play headline animation'}));act(()=>vi.advanceTimersByTime(5000));expect(screen.getByText('People first.')).toBeInTheDocument();});
