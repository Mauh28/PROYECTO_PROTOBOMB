from diffusers import DiffusionPipeline, StableDiffusionPipeline, StableDiffusionXLPipeline
from diffusers import DPMSolverMultistepScheduler, EulerAncestralDiscreteScheduler
from transformers import AutoTokenizer, AutoModelForCausalLM
import torch
import gc
from datetime import datetime


class UseLLM(object):
    def __init__(self):
        self.models_path = [
            {'ID': 0, 'NAME': 'Test', 'STORAGE': 'Test', 'PATH': 'Test'},
            {'ID': 1, 'NAME': 'Gemma-2b-it', 'STORAGE': 'HF', 'PATH': 'google/gemma-2b-it'},
            {'ID': 2, 'NAME': 'Stable Diffusion 1.5', 'STORAGE': 'HF', 'PATH': 'runwayml/stable-diffusion-v1-5'},
        ]

        self.device = "mps" if torch.backends.mps.is_available() else "cpu"
        self.image_name = 'salida/image'
        self.num_inference_steps = 15

        self.height = 512
        self.width = 512
        self.guidance_scale = 7.0
        self.use_device_map = False

        self.loras = [
            {'ID': 0, 'PATH': None},
        ]
        self.lora_path = None
        self.use_scheduler = None

        self.pipe = None
        self.tokenizer = None

        # Arranca por defecto con Gemma (ID 1)
        self.set_model(1)

        self.SHOW_IMAGE = False
        self.use_preconfig = True
        self.negative_prompt = "worst quality, bad quality, low quality, artifact, signature, watermark, blurr"

    def scheduler_EulerA(self, pipe):
        return EulerAncestralDiscreteScheduler.from_config(pipe.scheduler.config)

    def scheduler_DPMpp_2M_Karras(self, pipe):
        return DPMSolverMultistepScheduler.from_config(
            pipe.scheduler.config,
            use_karras_sigmas=True
        )

    def set_image_name(self, image_name):
        self.image_name = image_name

    def set_num_inference_steps(self, num_inference_steps):
        self.num_inference_steps = num_inference_steps

    def set_size(self, height, width):
        if height is not None:
            self.height = height
        if width is not None:
            self.width = width

    def set_show(self, show):
        if "True" in show or "true" in show or "T" in show or "t" in show:
            self.SHOW_IMAGE = True
        elif "False" in show or "false" in show or "F" in show or "f" in show:
            self.SHOW_IMAGE = False

    def load_model(self):
        # Liberar memoria RAM/MPS del modelo anterior antes de cargar el nuevo
        if self.pipe is not None:
            del self.pipe
            self.pipe = None
        if self.tokenizer is not None:
            del self.tokenizer
            self.tokenizer = None
        gc.collect()
        if self.device == "mps":
            torch.mps.empty_cache()

        model_path = self.models_path[self.model]['PATH']
        print(f"Cargando modelo {self.models_path[self.model]['NAME']} en {self.device}...")

        # Modelo 1: Gemma (Generación de texto)
        if self.model == 1:
            self.tokenizer = AutoTokenizer.from_pretrained(model_path)
            model = AutoModelForCausalLM.from_pretrained(
                model_path,
                torch_dtype=torch.float16
            )
            model.to(self.device)
            return model

        # Modelos de difusión (Generación de imágenes)
        if self.model in [2, 3]:
            pipe = DiffusionPipeline.from_pretrained(model_path, torch_dtype=torch.float16)
        elif self.model == 4:
            pipe = StableDiffusionPipeline.from_single_file(model_path, torch_dtype=torch.float16, use_safetensors=True)
        elif self.model in [14, 15, 16, 17]:
            pipe = StableDiffusionXLPipeline.from_single_file(model_path, torch_dtype=torch.float16, use_safetensors=True)
        elif self.model in [18, 19, 20]:
            pipe = StableDiffusionXLPipeline.from_single_file(
                model_path,
                torch_dtype=torch.float16,
                use_safetensors=True
            )
            if self.lora_path is not None:
                pipe.scheduler = EulerAncestralDiscreteScheduler.from_config(pipe.scheduler.config)
                pipe.load_lora_weights(self.lora_path, weight_scale=0.8)

        pipe.to(self.device)

        if self.use_scheduler is not None:
            if 'EulerA' in self.use_scheduler:
                pipe.scheduler = self.scheduler_EulerA(pipe)
            if 'Karras' in self.use_scheduler:
                pipe.scheduler = self.scheduler_DPMpp_2M_Karras(pipe)

        return pipe

    def set_model(self, model):
        self.model = model
        self.lora_path = None
        self.pipe = self.load_model()

    def set_lora(self, lora):
        if self.model in [18, 19, 20]:
            self.lora_path = self.loras[lora]['PATH']
        else:
            self.lora_path = None
        self.pipe = self.load_model()

    def set_scheduler(self, scheduler):
        self.use_scheduler = scheduler
        self.pipe = self.load_model()

    def set_guidance_scale(self, guidance_scale):
        self.guidance_scale = guidance_scale

    def generate_text(self, prompt):
        if self.model != 1:
            self.set_model(1)

        chat = [{"role": "user", "content": prompt}]
        formatted_prompt = self.tokenizer.apply_chat_template(
            chat, tokenize=False, add_generation_prompt=True
        )
        inputs = self.tokenizer(formatted_prompt, return_tensors="pt").to(self.device)

        with torch.no_grad():
            outputs = self.pipe.generate(
                **inputs,
                max_new_tokens=300,
                do_sample=True,
                temperature=0.7
            )

        # Extraer solo la respuesta generada sin repetir el prompt del usuario
        generated_tokens = outputs[0][inputs["input_ids"].shape[-1]:]
        response = self.tokenizer.decode(generated_tokens, skip_special_tokens=True)
        return response.strip()

    def generate_image(self, prompt):
        if self.model == 1:
            self.set_model(2)

        image = self.pipe(
            prompt=prompt,
            negative_prompt=self.negative_prompt,
            height=self.height,
            width=self.width,
            guidance_scale=self.guidance_scale,
            num_inference_steps=self.num_inference_steps
        ).images[0]

        img_path = self.get_output_file_name()
        image.save(img_path)

        if self.SHOW_IMAGE:
            image.show()

        return img_path

    def get_output_file_name(self):
        now = datetime.now()
        return self.image_name + f"_{now.year}_{now.month}_{now.day}_{now.hour}_{now.minute}_{now.second}.png"