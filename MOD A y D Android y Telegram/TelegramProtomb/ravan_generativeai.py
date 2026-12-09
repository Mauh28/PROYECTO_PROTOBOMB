import telegram
from RavanBot import MyBot

import torch
import diffusers
import transformers
from UsingLLMs import UseLLM

print(f"Telegram version     [{telegram.__version__}]")
print(f"Torch version        [{torch.__version__}]")
print(f"Diffusers version    [{diffusers.__version__}]")
print(f"Transformers version [{transformers.__version__}]")

llm = UseLLM()

bot = MyBot(llm)

bot.execute()


