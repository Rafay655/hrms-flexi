import {afterEach,expect,it,vi} from 'vitest';
import {render,screen,waitFor,cleanup} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {CameraCapture} from './camera-capture';
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();});
it('blocks capture and explains missing camera without providing a file picker',async()=>{
 const getUserMedia=vi.fn().mockRejectedValue(new DOMException('Missing camera','NotFoundError'));
 Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia}});
 const onCapture=vi.fn();render(<CameraCapture onCapture={onCapture} onCancel={vi.fn()}/>);
 expect(await screen.findByRole('alert')).toHaveTextContent('No camera was found');
 expect(screen.getByRole('button',{name:'Capture & clock in'})).toBeDisabled();expect(document.querySelector('input[type=file]')).toBeNull();expect(onCapture).not.toHaveBeenCalled();
});
it('shows a permission error and allows cancellation',async()=>{
 Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:vi.fn().mockRejectedValue(new DOMException('Denied','NotAllowedError'))}});
 const cancel=vi.fn();render(<CameraCapture onCapture={vi.fn()} onCancel={cancel}/>);
 expect(await screen.findByRole('alert')).toHaveTextContent('Camera access was denied');await userEvent.click(screen.getByRole('button',{name:'Cancel'}));expect(cancel).toHaveBeenCalledOnce();
});
it('stops the camera when the capture dialog closes',async()=>{
 const stop=vi.fn();vi.spyOn(HTMLMediaElement.prototype,'play').mockResolvedValue();
 const stream={getTracks:()=>[{stop}]};Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:vi.fn().mockResolvedValue(stream)}});
 const view=render(<CameraCapture onCapture={vi.fn()} onCancel={vi.fn()}/>);
 await waitFor(()=>expect(document.querySelector('video')?.srcObject).toBe(stream));view.unmount();expect(stop).toHaveBeenCalledOnce();
});
